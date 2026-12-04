using Dekovino.Access.Api.Contracts;
using Dekovino.Access.Infrastructure.Accounts;
using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Api.Routing;
using Dekovino.BuildingBlocks.Api.Validation;
using Dekovino.BuildingBlocks.Contracts.Paging;
using Dekovino.BuildingBlocks.Identity.Entities;
using Dekovino.BuildingBlocks.Identity.Persistence;
using Dekovino.BuildingBlocks.Identity.Services;
using Dekovino.BuildingBlocks.Security.Permissions;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace Dekovino.Access.Api.Endpoints;

/// <summary>
/// Access-management API behind the super-admin "Access Management" screen.
/// Lists users and roles, returns a user's permission matrix (grouped by module),
/// and saves role assignments + per-user permission overrides. All endpoints
/// require the SuperAdmin.Access.Manage permission (enforced server-side), and
/// <see cref="AccessGrantGuard"/> limits which users and grants a caller can touch.
/// </summary>
public static class AccessManagementEndpoints
{
    public static IEndpointRouteBuilder MapAccessManagementEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapApiGroup("access", "Access Management")
            .RequireAuthorization(Permissions.SuperAdmin.AccessManage);

        group.MapGet("/users", ListUsersAsync).WithName("ListUsers");
        group.MapGet("/roles", ListRolesAsync).WithName("ListRoles");
        group.MapGet("/users/{id:guid}/access", GetUserAccessAsync).WithName("GetUserAccess");
        group.MapPut("/users/{id:guid}/access", UpdateUserAccessAsync)
            .WithValidation<UpdateUserAccessRequest>().WithName("UpdateUserAccess");

        return app;
    }

    private static async Task<Ok<PagedResponse<UserSummary>>> ListUsersAsync(
        PlatformIdentityDbContext db,
        AccessGrantGuard guard,
        [AsParameters] PageRequest page,
        string? search,
        CancellationToken cancellationToken)
    {
        var query = guard.ManageableUsers().AsNoTracking();
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            query = query.Where(u => u.Email!.Contains(term) || u.FullName!.Contains(term));
        }

        var total = await query.LongCountAsync(cancellationToken);
        var users = await query
            .OrderBy(u => u.Email)
            .ThenBy(u => u.Id)
            .Skip(page.Skip).Take(page.PageSize)
            .Select(u => new { u.Id, u.Email, u.FullName, u.TenantId, u.IsActive })
            .ToListAsync(cancellationToken);

        var ids = users.Select(u => u.Id).ToList();
        var rolesByUser = await db.UserRoles
            .Where(ur => ids.Contains(ur.UserId))
            .Join(db.Roles, ur => ur.RoleId, r => r.Id, (ur, r) => new { ur.UserId, r.Name })
            .ToListAsync(cancellationToken);

        var items = users.Select(u => new UserSummary(
            u.Id, u.Email, u.FullName, u.TenantId, u.IsActive,
            rolesByUser.Where(r => r.UserId == u.Id).Select(r => r.Name!).ToList())).ToList();

        return TypedResults.Ok(PagedResponse<UserSummary>.Create(items, total, page.PageNumber, page.PageSize));
    }

    private static async Task<Ok<List<RoleSummary>>> ListRolesAsync(
        PlatformIdentityDbContext db, CancellationToken cancellationToken)
    {
        var roles = await db.Roles.AsNoTracking()
            .OrderBy(r => r.ModuleArea).ThenBy(r => r.Name)
            .Select(r => new RoleSummary(r.Id, r.Name!, r.ModuleArea, r.IsSystemRole))
            .ToListAsync(cancellationToken);
        return TypedResults.Ok(roles);
    }

    private static async Task<Results<Ok<UserAccessView>, NotFound>> GetUserAccessAsync(
        Guid id,
        PlatformIdentityDbContext db,
        AccessGrantGuard guard,
        CancellationToken cancellationToken)
    {
        if (!await guard.ManageableUsers().AnyAsync(u => u.Id == id, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        var roleIds = await db.UserRoles.Where(ur => ur.UserId == id)
            .Select(ur => ur.RoleId).ToListAsync(cancellationToken);
        var roleNames = await db.Roles.Where(r => roleIds.Contains(r.Id))
            .Select(r => r.Name!).ToListAsync(cancellationToken);

        // Permissions granted by the user's roles.
        var rolePermIds = await db.RolePermissions
            .Where(rp => roleIds.Contains(rp.RoleId))
            .Select(rp => rp.PermissionId).Distinct().ToListAsync(cancellationToken);
        var rolePermSet = rolePermIds.ToHashSet();

        var overrides = await db.UserPermissions
            .Where(up => up.UserId == id)
            .ToDictionaryAsync(up => up.PermissionId, up => up.IsGranted, cancellationToken);

        var allPerms = await db.Permissions.AsNoTracking()
            .OrderBy(p => p.ModuleArea).ThenBy(p => p.Name).ToListAsync(cancellationToken);

        var view = allPerms.Select(p => new PermissionGrantView(
            Name: p.Name,
            ModuleArea: p.ModuleArea,
            GrantedByRole: rolePermSet.Contains(p.Id),
            UserOverride: overrides.TryGetValue(p.Id, out var g) ? g : null)).ToList();

        return TypedResults.Ok(new UserAccessView(id, roleNames, view));
    }

    private static async Task<Results<NoContent, NotFound, ForbidHttpResult, ValidationProblem>> UpdateUserAccessAsync(
        Guid id,
        UpdateUserAccessRequest request,
        PlatformIdentityDbContext db,
        AccessGrantGuard guard,
        ICurrentUser currentUser,
        ILoggerFactory loggerFactory,
        CancellationToken cancellationToken)
    {
        if (!await guard.ManageableUsers().AnyAsync(u => u.Id == id, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        if (guard.IsSelf(id))
        {
            // Nobody edits their own access; another administrator must do it.
            return TypedResults.Forbid();
        }

        var targetRoleIds = request.RoleIds.Distinct().ToHashSet();
        var validRoleIds = await db.Roles.Where(r => targetRoleIds.Contains(r.Id))
            .Select(r => r.Id).ToListAsync(cancellationToken);
        if (validRoleIds.Count != targetRoleIds.Count)
        {
            return TypedResults.ValidationProblem(new Dictionary<string, string[]>
            {
                ["roleIds"] = ["One or more role ids do not exist."],
            });
        }

        var permByName = await db.Permissions
            .ToDictionaryAsync(p => p.Name, p => p.Id, cancellationToken);
        var unknown = request.Overrides.Where(o => !permByName.ContainsKey(o.PermissionName))
            .Select(o => o.PermissionName).ToList();
        if (unknown.Count > 0)
        {
            return TypedResults.ValidationProblem(new Dictionary<string, string[]>
            {
                ["overrides"] = [$"Unknown permissions: {string.Join(", ", unknown)}"],
            });
        }

        // Last entry wins if a permission is listed twice.
        var targetOverrides = new Dictionary<int, bool>();
        foreach (var o in request.Overrides)
        {
            targetOverrides[permByName[o.PermissionName]] = o.IsGranted;
        }

        var errors = await guard.ValidateAsync(id, targetRoleIds, targetOverrides, cancellationToken);
        if (errors.Count > 0)
        {
            return TypedResults.ValidationProblem(errors);
        }

        // --- Roles: replace the user's role set ---
        var currentRoleIds = await db.UserRoles.Where(ur => ur.UserId == id)
            .Select(ur => ur.RoleId).ToListAsync(cancellationToken);
        db.UserRoles.RemoveRange(db.UserRoles.Where(ur => ur.UserId == id && !targetRoleIds.Contains(ur.RoleId)));
        foreach (var rid in targetRoleIds.Where(r => !currentRoleIds.Contains(r)))
        {
            db.UserRoles.Add(new ApplicationUserRole { UserId = id, RoleId = rid });
        }

        // --- Per-user permission overrides: replace the set ---
        db.UserPermissions.RemoveRange(db.UserPermissions.Where(up => up.UserId == id));
        foreach (var (permissionId, isGranted) in targetOverrides)
        {
            db.UserPermissions.Add(new UserPermission
            {
                UserId = id,
                PermissionId = permissionId,
                IsGranted = isGranted,
            });
        }

        await db.SaveChangesAsync(cancellationToken);

        // End the user's sessions so the new access applies on the next sign-in.
        // (Access tokens already issued stay valid until they expire, at most
        // IdentityTokens:AccessTokenMinutes.)
        var now = DateTimeOffset.UtcNow;
        await db.RefreshTokens
            .Where(t => t.UserId == id && t.RevokedAtUtc == null)
            .ExecuteUpdateAsync(
                s => s.SetProperty(t => t.RevokedAtUtc, now)
                      .SetProperty(t => t.RevokedReason, RefreshTokenRevocation.AccessChanged),
                cancellationToken);

        SecurityEvents.AccessChanged(
            loggerFactory.CreateLogger(SecurityEvents.Category),
            Guid.TryParse(currentUser.UserId, out var actorId) ? actorId : null,
            id,
            targetRoleIds.Count,
            targetOverrides.Count);

        return TypedResults.NoContent();
    }
}
