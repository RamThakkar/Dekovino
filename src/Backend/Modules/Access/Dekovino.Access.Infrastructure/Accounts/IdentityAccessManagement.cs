using Dekovino.Access.Application.Management;
using Dekovino.Access.Domain;
using Dekovino.BuildingBlocks.Abstractions.Errors;
using Dekovino.BuildingBlocks.Abstractions.Paging;
using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.BuildingBlocks.Identity.Entities;
using Dekovino.BuildingBlocks.Identity.Persistence;
using Dekovino.BuildingBlocks.Identity.Services;
using FluentValidation;
using FluentValidation.Results;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace Dekovino.Access.Infrastructure.Accounts;

/// <summary>
/// <see cref="IAccessManagement"/> on the identity store. Every read and write goes through
/// <see cref="AccessGrantGuard"/>; a change ends the user's sessions and is written to the
/// security log.
/// </summary>
internal sealed class IdentityAccessManagement : IAccessManagement
{
    private readonly PlatformIdentityDbContext _db;
    private readonly AccessGrantGuard _guard;
    private readonly ICurrentUser _caller;
    private readonly IClock _clock;
    private readonly ILogger _logger;

    public IdentityAccessManagement(
        PlatformIdentityDbContext db, AccessGrantGuard guard, ICurrentUser caller, IClock clock, ILoggerFactory loggerFactory)
    {
        ArgumentNullException.ThrowIfNull(loggerFactory);
        _db = db;
        _guard = guard;
        _caller = caller;
        _clock = clock;
        _logger = loggerFactory.CreateLogger(SecurityEvents.Category);
    }

    public async Task<PagedResult<UserSummary>> ListUsersAsync(string? search, int pageNumber, int pageSize, CancellationToken cancellationToken = default)
    {
        var query = _guard.ManageableUsers().AsNoTracking();
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            query = query.Where(u => u.Email!.Contains(term) || u.FullName!.Contains(term));
        }

        var total = await query.LongCountAsync(cancellationToken).ConfigureAwait(false);
        var users = await query
            .OrderBy(u => u.Email)
            .ThenBy(u => u.Id)
            .Skip((Math.Max(pageNumber, 1) - 1) * pageSize).Take(pageSize)
            .Select(u => new { u.Id, u.Email, u.FullName, u.TenantId, u.IsActive })
            .ToListAsync(cancellationToken).ConfigureAwait(false);

        var ids = users.Select(u => u.Id).ToList();
        var rolesByUser = await _db.UserRoles
            .Where(ur => ids.Contains(ur.UserId))
            .Join(_db.Roles, ur => ur.RoleId, r => r.Id, (ur, r) => new { ur.UserId, r.Name })
            .ToListAsync(cancellationToken).ConfigureAwait(false);

        var items = users.Select(u => new UserSummary(
            u.Id, u.Email, u.FullName, u.TenantId, u.IsActive,
            rolesByUser.Where(r => r.UserId == u.Id).Select(r => r.Name!).ToList())).ToList();
        return new PagedResult<UserSummary>(items, total, pageNumber, pageSize);
    }

    public async Task<IReadOnlyList<RoleSummary>> ListRolesAsync(CancellationToken cancellationToken = default) =>
        await _db.Roles.AsNoTracking()
            .OrderBy(r => r.ModuleArea).ThenBy(r => r.Name)
            .Select(r => new RoleSummary(r.Id, r.Name!, r.ModuleArea, r.IsSystemRole))
            .ToListAsync(cancellationToken).ConfigureAwait(false);

    public async Task<UserAccessView> GetUserAccessAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        await EnsureManageableAsync(userId, cancellationToken).ConfigureAwait(false);

        var roleIds = await _db.UserRoles.Where(ur => ur.UserId == userId)
            .Select(ur => ur.RoleId).ToListAsync(cancellationToken).ConfigureAwait(false);
        var roleNames = await _db.Roles.Where(r => roleIds.Contains(r.Id))
            .Select(r => r.Name!).ToListAsync(cancellationToken).ConfigureAwait(false);

        // Permissions granted by the user's roles.
        var fromRoles = (await _db.RolePermissions
            .Where(rp => roleIds.Contains(rp.RoleId))
            .Select(rp => rp.PermissionId).Distinct().ToListAsync(cancellationToken).ConfigureAwait(false)).ToHashSet();
        var overrides = await _db.UserPermissions
            .Where(up => up.UserId == userId)
            .ToDictionaryAsync(up => up.PermissionId, up => up.IsGranted, cancellationToken).ConfigureAwait(false);
        var all = await _db.Permissions.AsNoTracking()
            .OrderBy(p => p.ModuleArea).ThenBy(p => p.Name).ToListAsync(cancellationToken).ConfigureAwait(false);

        var view = all.Select(p => new PermissionGrantView(
            p.Name, p.ModuleArea, fromRoles.Contains(p.Id), overrides.TryGetValue(p.Id, out var granted) ? granted : null)).ToList();
        return new UserAccessView(userId, roleNames, view);
    }

    public async Task UpdateUserAccessAsync(Guid userId, UpdateUserAccessRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        await EnsureManageableAsync(userId, cancellationToken).ConfigureAwait(false);
        if (_guard.IsSelf(userId))
        {
            throw new UnauthorizedAccessException("Nobody changes their own access; another administrator must do it.");
        }

        var targetRoleIds = request.RoleIds.Distinct().ToHashSet();
        var validRoles = await _db.Roles.CountAsync(r => targetRoleIds.Contains(r.Id), cancellationToken).ConfigureAwait(false);
        if (validRoles != targetRoleIds.Count)
        {
            throw Invalid("roleIds", "One or more role ids do not exist.");
        }

        var permissionIds = await _db.Permissions.ToDictionaryAsync(p => p.Name, p => p.Id, cancellationToken).ConfigureAwait(false);
        var unknown = request.Overrides.Where(o => !permissionIds.ContainsKey(o.PermissionName)).Select(o => o.PermissionName).ToList();
        if (unknown.Count > 0)
        {
            throw Invalid("overrides", $"Unknown permissions: {string.Join(", ", unknown)}");
        }

        // The last entry wins when a permission is listed twice.
        var targetOverrides = new Dictionary<int, bool>();
        foreach (var o in request.Overrides)
        {
            targetOverrides[permissionIds[o.PermissionName]] = o.IsGranted;
        }

        var errors = await _guard.ValidateAsync(userId, targetRoleIds, targetOverrides, cancellationToken).ConfigureAwait(false);
        if (errors.Count > 0)
        {
            throw new ValidationException(errors.SelectMany(e => e.Value.Select(message => new ValidationFailure(e.Key, message))));
        }

        // Roles: replace the user's role set.
        var currentRoleIds = await _db.UserRoles.Where(ur => ur.UserId == userId)
            .Select(ur => ur.RoleId).ToListAsync(cancellationToken).ConfigureAwait(false);
        _db.UserRoles.RemoveRange(_db.UserRoles.Where(ur => ur.UserId == userId && !targetRoleIds.Contains(ur.RoleId)));
        _db.UserRoles.AddRange(targetRoleIds.Where(r => !currentRoleIds.Contains(r)).Select(r => new ApplicationUserRole { UserId = userId, RoleId = r }));

        // Per-user permission overrides: replace the set.
        _db.UserPermissions.RemoveRange(_db.UserPermissions.Where(up => up.UserId == userId));
        _db.UserPermissions.AddRange(targetOverrides.Select(o => new UserPermission { UserId = userId, PermissionId = o.Key, IsGranted = o.Value }));
        await _db.SaveChangesAsync(cancellationToken).ConfigureAwait(false);

        // End the user's sessions so the new access applies on the next sign-in (issued access
        // tokens stay valid until they expire, at most IdentityTokens:AccessTokenMinutes).
        var now = _clock.UtcNow;
        await _db.RefreshTokens
            .Where(t => t.UserId == userId && t.RevokedAtUtc == null)
            .ExecuteUpdateAsync(
                s => s.SetProperty(t => t.RevokedAtUtc, now).SetProperty(t => t.RevokedReason, RefreshTokenRevocation.AccessChanged),
                cancellationToken).ConfigureAwait(false);

        SecurityEvents.AccessChanged(
            _logger, Guid.TryParse(_caller.UserId, out var actorId) ? actorId : null, userId, targetRoleIds.Count, targetOverrides.Count);
    }

    private async Task EnsureManageableAsync(Guid userId, CancellationToken cancellationToken)
    {
        if (!await _guard.ManageableUsers().AnyAsync(u => u.Id == userId, cancellationToken).ConfigureAwait(false))
        {
            throw new NotFoundException($"User {userId} was not found.", AccessErrors.UserNotFound);
        }
    }

    private static ValidationException Invalid(string field, string message) => new([new ValidationFailure(field, message)]);
}
