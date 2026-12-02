using Dekovino.Access.Api.Contracts;
using Dekovino.BuildingBlocks.Contracts.Paging;
using Dekovino.BuildingBlocks.Identity.Entities;
using Dekovino.BuildingBlocks.Identity.Persistence;
using Dekovino.BuildingBlocks.Security.Permissions;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;

namespace Dekovino.Access.Api.Endpoints;

/// <summary>
/// Access-management API behind the super-admin "Access Management" screen.
/// Lists users and roles, returns a user's permission matrix (grouped by module),
/// and saves role assignments + per-user permission overrides. All endpoints
/// require the SuperAdmin.Access.Manage permission (enforced server-side).
/// </summary>
public static class AccessManagementEndpoints
{
    public static IEndpointRouteBuilder MapAccessManagementEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/access")
            .WithTags("Access Management")
            .RequireAuthorization(Permissions.SuperAdmin.AccessManage);

        group.MapGet("/users", ListUsersAsync).WithName("ListUsers");
        group.MapGet("/roles", ListRolesAsync).WithName("ListRoles");
        group.MapGet("/users/{id:guid}/access", GetUserAccessAsync).WithName("GetUserAccess");
        group.MapPut("/users/{id:guid}/access", UpdateUserAccessAsync).WithName("UpdateUserAccess");

        return app;
    }

    private static async Task<Ok<PagedResponse<UserSummary>>> ListUsersAsync(
        PlatformIdentityDbContext db,
        string? search,
        int pageNumber = 1,
        int pageSize = 20,
        CancellationToken cancellationToken = default)
    {
        var size = Math.Clamp(pageSize, 1, 100);
        var page = Math.Max(pageNumber, 1);

        var query = db.Users.AsNoTracking();
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            query = query.Where(u => u.Email!.Contains(term) || u.FullName!.Contains(term));
        }

        var total = await query.LongCountAsync(cancellationToken);
        var users = await query
            .OrderBy(u => u.Email)
            .Skip((page - 1) * size).Take(size)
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

        return TypedResults.Ok(PagedResponse<UserSummary>.Create(items, total, page, size));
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
        CancellationToken cancellationToken)
    {
        if (!await db.Users.AnyAsync(u => u.Id == id, cancellationToken))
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

    private static async Task<Results<NoContent, NotFound, ValidationProblem>> UpdateUserAccessAsync(
        Guid id,
        UpdateUserAccessRequest request,
        PlatformIdentityDbContext db,
        UserManager<ApplicationUser> userManager,
        CancellationToken cancellationToken)
    {
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == id, cancellationToken);
        if (user is null)
        {
            return TypedResults.NotFound();
        }

        // --- Roles: replace the user's role set ---
        var currentRoleIds = await db.UserRoles.Where(ur => ur.UserId == id)
            .Select(ur => ur.RoleId).ToListAsync(cancellationToken);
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

        var toRemove = db.UserRoles.Where(ur => ur.UserId == id && !targetRoleIds.Contains(ur.RoleId));
        db.UserRoles.RemoveRange(toRemove);
        foreach (var rid in targetRoleIds.Where(r => !currentRoleIds.Contains(r)))
        {
            db.UserRoles.Add(new ApplicationUserRole { UserId = id, RoleId = rid });
        }

        // --- Per-user permission overrides: replace the set ---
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

        var existingOverrides = db.UserPermissions.Where(up => up.UserId == id);
        db.UserPermissions.RemoveRange(existingOverrides);
        foreach (var o in request.Overrides)
        {
            db.UserPermissions.Add(new UserPermission
            {
                UserId = id,
                PermissionId = permByName[o.PermissionName],
                IsGranted = o.IsGranted,
            });
        }

        await db.SaveChangesAsync(cancellationToken);

        // Revoke the user's refresh tokens so new permissions take effect on next login/refresh.
        var tokens = db.RefreshTokens.Where(t => t.UserId == id && t.RevokedAtUtc == null);
        await foreach (var t in tokens.AsAsyncEnumerable().WithCancellation(cancellationToken))
        {
            t.RevokedAtUtc = DateTimeOffset.UtcNow;
        }
        await db.SaveChangesAsync(cancellationToken);

        return TypedResults.NoContent();
    }
}
