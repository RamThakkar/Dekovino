using Dekovino.Access.Application;
using Dekovino.Access.Application.Accounts;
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
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace Dekovino.Access.Infrastructure.Accounts;

/// <summary>
/// <see cref="IUserAccounts"/> over ASP.NET Core Identity. Visibility and every
/// permission change go through <see cref="AccessGrantGuard"/>: callers see only
/// users they may manage, never change their own access, and (unless platform
/// staff) grant only permissions they hold. Changes end the user's sessions so
/// new access applies on the next sign-in.
/// </summary>
internal sealed class IdentityUserAccounts : IUserAccounts
{
    private readonly UserManager<ApplicationUser> _users;
    private readonly RoleManager<ApplicationRole> _roles;
    private readonly PlatformIdentityDbContext _db;
    private readonly AccessGrantGuard _guard;
    private readonly ICurrentUser _caller;
    private readonly IClock _clock;
    private readonly ILogger _securityLog;

    public IdentityUserAccounts(
        UserManager<ApplicationUser> users,
        RoleManager<ApplicationRole> roles,
        PlatformIdentityDbContext db,
        AccessGrantGuard guard,
        ICurrentUser caller,
        IClock clock,
        ILoggerFactory loggerFactory)
    {
        ArgumentNullException.ThrowIfNull(loggerFactory);
        _users = users;
        _roles = roles;
        _db = db;
        _guard = guard;
        _caller = caller;
        _clock = clock;
        _securityLog = loggerFactory.CreateLogger(SecurityEvents.Category);
    }

    public async Task<PagedResult<UserAccount>> SearchAsync(UserAccountQuery query, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(query);
        var roles = query.Roles.ToList();

        var users = _guard.ManageableUsers().AsNoTracking()
            .Where(u => _db.UserRoles.Any(ur => ur.UserId == u.Id && _db.Roles.Any(r => r.Id == ur.RoleId && roles.Contains(r.Name!))));

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = query.Search.Trim();
            users = users.Where(u => (u.FullName != null && u.FullName.Contains(term))
                || (u.Email != null && u.Email.Contains(term))
                || (u.ReferenceId != null && u.ReferenceId.Contains(term))
                || (u.WhatsAppNumber != null && u.WhatsAppNumber.Contains(term)));
        }

        var page = Math.Max(query.PageNumber, 1);
        var size = Math.Max(query.PageSize, 1);
        var total = await users.LongCountAsync(cancellationToken).ConfigureAwait(false);
        var ids = await users.OrderBy(u => u.FullName).ThenBy(u => u.Id)
            .Skip((page - 1) * size).Take(size)
            .Select(u => u.Id)
            .ToListAsync(cancellationToken).ConfigureAwait(false);

        return new PagedResult<UserAccount>(await LoadAsync(ids, cancellationToken).ConfigureAwait(false), total, page, size);
    }

    public async Task<UserAccount?> FindAsync(Guid userId, CancellationToken cancellationToken = default) =>
        (await FindManyAsync([userId], cancellationToken).ConfigureAwait(false)).FirstOrDefault();

    public async Task<IReadOnlyList<UserAccount>> FindManyAsync(IReadOnlyCollection<Guid> userIds, CancellationToken cancellationToken = default)
    {
        if (userIds.Count == 0)
        {
            return [];
        }

        var visible = await _guard.ManageableUsers().Where(u => userIds.Contains(u.Id)).Select(u => u.Id)
            .ToListAsync(cancellationToken).ConfigureAwait(false);
        return await LoadAsync(visible, cancellationToken).ConfigureAwait(false);
    }

    public Task<bool> IsEmailTakenAsync(string email, Guid? exceptUserId, CancellationToken cancellationToken = default)
    {
        var normalized = _users.NormalizeEmail(email);
        return _db.Users.AnyAsync(u => u.NormalizedEmail == normalized && u.Id != exceptUserId, cancellationToken);
    }

    public Task<bool> IsReferenceTakenAsync(string role, string referenceId, Guid? exceptUserId, CancellationToken cancellationToken = default) =>
        _db.Users.AnyAsync(
            u => u.ReferenceId == referenceId && u.Id != exceptUserId
                && _db.UserRoles.Any(ur => ur.UserId == u.Id && _db.Roles.Any(r => r.Id == ur.RoleId && r.Name == role)),
            cancellationToken);

    public async Task<Guid> CreateAsync(UserProfile profile, string? password, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(profile);

        var user = new ApplicationUser { Id = Guid.CreateVersion7(), CreatedAtUtc = _clock.UtcNow };
        user.UserName = profile.Email ?? $"user-{user.Id:N}";
        Apply(user, profile);

        ThrowIfFailed(string.IsNullOrEmpty(password)
            ? await _users.CreateAsync(user).ConfigureAwait(false)
            : await _users.CreateAsync(user, password).ConfigureAwait(false));

        try
        {
            var role = await EnsureRoleAsync(profile.Role, cancellationToken).ConfigureAwait(false);
            ThrowIfFailed(await _users.AddToRoleAsync(user, role).ConfigureAwait(false));
        }
        catch
        {
            await _users.DeleteAsync(user).ConfigureAwait(false);
            throw;
        }

        return user.Id;
    }

    public async Task UpdateAsync(Guid userId, UserProfile profile, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(profile);
        var user = await LoadForChangeAsync(userId, cancellationToken).ConfigureAwait(false);

        // Accounts that sign in by email follow the email; dealer accounts keep their mobile user name.
        if (user.UserName is null
            || string.Equals(user.UserName, user.Email, StringComparison.OrdinalIgnoreCase)
            || user.UserName.StartsWith("user-", StringComparison.Ordinal))
        {
            user.UserName = profile.Email ?? user.UserName;
        }

        // One assignable role per user: replace the other non-system roles. The new
        // role set goes through the grant rules first (a role can carry permissions,
        // e.g. platform scope, the caller may not hand out).
        var target = await EnsureRoleAsync(profile.Role, cancellationToken).ConfigureAwait(false);
        var current = await _db.UserRoles.Where(ur => ur.UserId == userId)
            .Join(_db.Roles, ur => ur.RoleId, r => r.Id, (_, r) => new { r.Id, r.Name, r.IsSystemRole })
            .ToListAsync(cancellationToken).ConfigureAwait(false);
        var targetRoleId = await _db.Roles.Where(r => r.Name == target).Select(r => r.Id).SingleAsync(cancellationToken).ConfigureAwait(false);
        var targetRoleIds = current.Where(r => r.IsSystemRole).Select(r => r.Id).Append(targetRoleId).Distinct().ToList();
        var overrides = await _db.UserPermissions.Where(up => up.UserId == userId)
            .ToDictionaryAsync(up => up.PermissionId, up => up.IsGranted, cancellationToken).ConfigureAwait(false);
        var errors = await _guard.ValidateAsync(userId, targetRoleIds, overrides, cancellationToken).ConfigureAwait(false);
        if (errors.Count > 0)
        {
            throw new ValidationException(errors.SelectMany(e => e.Value.Select(m => new ValidationFailure("Role", m))));
        }

        Apply(user, profile);
        ThrowIfFailed(await _users.UpdateAsync(user).ConfigureAwait(false));

        var remove = current.Where(r => !r.IsSystemRole && r.Name != target).Select(r => r.Name!).ToList();
        if (remove.Count > 0)
        {
            ThrowIfFailed(await _users.RemoveFromRolesAsync(user, remove).ConfigureAwait(false));
        }

        if (current.TrueForAll(r => r.Name != target))
        {
            ThrowIfFailed(await _users.AddToRoleAsync(user, target).ConfigureAwait(false));
        }

        if (remove.Count > 0)
        {
            await RevokeSessionsAsync(userId, cancellationToken).ConfigureAwait(false);
        }
    }

    public async Task SetPermissionsAsync(
        Guid userId,
        IReadOnlySet<string> managed,
        IReadOnlySet<string> granted,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(managed);
        ArgumentNullException.ThrowIfNull(granted);
        await LoadForChangeAsync(userId, cancellationToken).ConfigureAwait(false);

        var names = managed.Union(granted).ToList();
        var ids = await _db.Permissions.Where(p => names.Contains(p.Name))
            .ToDictionaryAsync(p => p.Name, p => p.Id, cancellationToken).ConfigureAwait(false);
        var unknown = granted.Where(n => !ids.ContainsKey(n)).ToList();
        if (unknown.Count > 0)
        {
            throw new InvalidOperationException($"Permissions not in the catalogue: {string.Join(", ", unknown)}.");
        }

        var managedIds = managed.Where(ids.ContainsKey).Select(n => ids[n]).ToHashSet();
        var current = await _db.UserPermissions.Where(up => up.UserId == userId).ToListAsync(cancellationToken).ConfigureAwait(false);

        var target = current.Where(up => !managedIds.Contains(up.PermissionId)).ToDictionary(up => up.PermissionId, up => up.IsGranted);
        foreach (var name in granted)
        {
            target[ids[name]] = true;
        }

        var roleIds = await _db.UserRoles.Where(ur => ur.UserId == userId).Select(ur => ur.RoleId)
            .ToListAsync(cancellationToken).ConfigureAwait(false);
        var errors = await _guard.ValidateAsync(userId, roleIds, target, cancellationToken).ConfigureAwait(false);
        if (errors.Count > 0)
        {
            throw new ValidationException(errors.SelectMany(e => e.Value.Select(m => new ValidationFailure("Permissions", m))));
        }

        _db.UserPermissions.RemoveRange(current.Where(up => managedIds.Contains(up.PermissionId)));
        _db.UserPermissions.AddRange(granted.Select(n => new UserPermission { UserId = userId, PermissionId = ids[n], IsGranted = true }));
        await _db.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        await RevokeSessionsAsync(userId, cancellationToken).ConfigureAwait(false);

        SecurityEvents.AccessChanged(
            _securityLog, Guid.TryParse(_caller.UserId, out var actor) ? actor : null, userId, roleIds.Count, target.Count);
    }

    public async Task SetActiveAsync(Guid userId, bool isActive, CancellationToken cancellationToken = default)
    {
        var user = await LoadForChangeAsync(userId, cancellationToken).ConfigureAwait(false);
        if (user.IsActive == isActive)
        {
            return;
        }

        user.IsActive = isActive;
        ThrowIfFailed(await _users.UpdateAsync(user).ConfigureAwait(false));
        if (!isActive)
        {
            await RevokeSessionsAsync(userId, cancellationToken).ConfigureAwait(false);
        }
    }

    public async Task DeleteAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        // Undo of a failed create is called for a user that may not be "manageable" yet.
        var user = await _users.FindByIdAsync(userId.ToString()).ConfigureAwait(false);
        if (user is null)
        {
            return;
        }

        if (_guard.IsSelf(userId))
        {
            throw new UnauthorizedAccessException("You can't remove your own account.");
        }

        ThrowIfFailed(await _users.DeleteAsync(user).ConfigureAwait(false)); // sessions and grants cascade
    }

    private static void Apply(ApplicationUser user, UserProfile profile)
    {
        user.FullName = profile.Name;
        user.Email = profile.Email;
        user.EmailConfirmed = profile.Email is not null;
        user.WhatsAppNumber = profile.WhatsApp;
        user.ReferenceId = profile.ReferenceId;
        user.TenantId = profile.TenantId;
    }

    /// <summary>A user the caller may change: visible to them and not themselves.</summary>
    private async Task<ApplicationUser> LoadForChangeAsync(Guid userId, CancellationToken cancellationToken)
    {
        if (_guard.IsSelf(userId))
        {
            throw new UnauthorizedAccessException("You can't change your own access; ask another administrator.");
        }

        return await _guard.ManageableUsers().FirstOrDefaultAsync(u => u.Id == userId, cancellationToken).ConfigureAwait(false)
            ?? throw new NotFoundException($"User {userId} was not found.", AccessErrors.UserNotFound);
    }

    /// <summary>Creates the role if missing and makes sure it carries its configured permissions.</summary>
    private async Task<string> EnsureRoleAsync(UserRoleOption option, CancellationToken cancellationToken)
    {
        var role = await _roles.FindByNameAsync(option.Name).ConfigureAwait(false);
        if (role is null)
        {
            role = new ApplicationRole
            {
                Name = option.Name,
                ModuleArea = option.Kind.ToString(),
                Description = $"Assignable in User Management ({option.Kind}).",
            };
            ThrowIfFailed(await _roles.CreateAsync(role).ConfigureAwait(false));
        }

        if (option.Permissions.Length > 0)
        {
            var wanted = option.Permissions.ToList();
            var missing = await _db.Permissions
                .Where(p => wanted.Contains(p.Name) && !_db.RolePermissions.Any(rp => rp.RoleId == role.Id && rp.PermissionId == p.Id))
                .Select(p => p.Id)
                .ToListAsync(cancellationToken).ConfigureAwait(false);
            if (missing.Count > 0)
            {
                _db.RolePermissions.AddRange(missing.Select(id => new RolePermission { RoleId = role.Id, PermissionId = id }));
                await _db.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
            }
        }

        return option.Name;
    }

    private async Task<List<UserAccount>> LoadAsync(IReadOnlyList<Guid> ids, CancellationToken cancellationToken)
    {
        if (ids.Count == 0)
        {
            return [];
        }

        var users = await _db.Users.AsNoTracking().Where(u => ids.Contains(u.Id))
            .Select(u => new { u.Id, u.FullName, u.UserName, u.Email, u.WhatsAppNumber, u.ReferenceId, u.TenantId, u.IsActive, u.CreatedAtUtc })
            .ToListAsync(cancellationToken).ConfigureAwait(false);

        var roles = await _db.UserRoles.Where(ur => ids.Contains(ur.UserId))
            .Join(_db.Roles, ur => ur.RoleId, r => r.Id, (ur, r) => new { ur.UserId, r.Name, r.IsSystemRole })
            .ToListAsync(cancellationToken).ConfigureAwait(false);

        var rolePermissions = await _db.UserRoles.Where(ur => ids.Contains(ur.UserId))
            .Join(_db.RolePermissions, ur => ur.RoleId, rp => rp.RoleId, (ur, rp) => new { ur.UserId, rp.PermissionId })
            .Join(_db.Permissions, x => x.PermissionId, p => p.Id, (x, p) => new { x.UserId, p.Name })
            .ToListAsync(cancellationToken).ConfigureAwait(false);

        var overrides = await _db.UserPermissions.Where(up => ids.Contains(up.UserId))
            .Select(up => new { up.UserId, up.Permission.Name, up.IsGranted })
            .ToListAsync(cancellationToken).ConfigureAwait(false);

        var byId = users.ToDictionary(u => u.Id);
        var result = new List<UserAccount>(ids.Count);
        foreach (var id in ids)
        {
            if (!byId.TryGetValue(id, out var u))
            {
                continue;
            }

            // Same rule as the token: role permissions, plus granted, minus denied overrides.
            var effective = rolePermissions.Where(rp => rp.UserId == id).Select(rp => rp.Name).ToHashSet(StringComparer.Ordinal);
            foreach (var o in overrides.Where(o => o.UserId == id))
            {
                if (o.IsGranted)
                {
                    effective.Add(o.Name);
                }
                else
                {
                    effective.Remove(o.Name);
                }
            }

            var userRoles = roles.Where(r => r.UserId == id).ToList();
            var role = (userRoles.Find(r => !r.IsSystemRole) ?? userRoles.FirstOrDefault())?.Name;

            result.Add(new UserAccount(
                u.Id, u.FullName ?? u.UserName ?? string.Empty, u.Email, u.WhatsAppNumber, u.ReferenceId, role, u.TenantId, u.IsActive,
                effective, u.CreatedAtUtc));
        }

        return result;
    }

    private Task<int> RevokeSessionsAsync(Guid userId, CancellationToken cancellationToken)
    {
        var now = _clock.UtcNow;
        return _db.RefreshTokens
            .Where(t => t.UserId == userId && t.RevokedAtUtc == null)
            .ExecuteUpdateAsync(
                s => s.SetProperty(t => t.RevokedAtUtc, now).SetProperty(t => t.RevokedReason, RefreshTokenRevocation.AccessChanged),
                cancellationToken);
    }

    /// <summary>Identity errors (weak password, invalid name) become a 400 with field errors.</summary>
    private static void ThrowIfFailed(IdentityResult result)
    {
        if (!result.Succeeded)
        {
            throw new ValidationException(result.Errors.Select(e => new ValidationFailure(
                e.Code.Contains("Password", StringComparison.Ordinal) ? "Password" : "Account",
                e.Description) { ErrorCode = e.Code }));
        }
    }
}
