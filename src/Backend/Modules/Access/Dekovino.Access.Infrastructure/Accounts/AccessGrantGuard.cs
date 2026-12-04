using Dekovino.Access.Application;
using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Identity.Entities;
using Dekovino.BuildingBlocks.Identity.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Dekovino.Access.Infrastructure.Accounts;

/// <summary>
/// The rules that stop access management from being used to gain privileges.
/// <list type="number">
///   <item>Callers only see and change users of their own tenant, unless they have platform scope.</item>
///   <item>Nobody changes their own roles or permissions.</item>
///   <item>Only platform-scope callers assign or remove system roles (e.g. Super Administrator).</item>
///   <item>Other callers can only give a user permissions they hold themselves.</item>
///   <item>The last active Super Administrator can't lose that role.</item>
/// </list>
/// </summary>
public sealed class AccessGrantGuard
{
    private readonly PlatformIdentityDbContext _db;
    private readonly ICurrentUser _caller;

    public AccessGrantGuard(PlatformIdentityDbContext db, ICurrentUser caller)
    {
        _db = db;
        _caller = caller;
    }

    /// <summary>
    /// Users the caller may see and manage. Customer accounts are never among them: their access
    /// is fixed by the customer role, and granting a customer staff permissions must be impossible.
    /// </summary>
    public IQueryable<ApplicationUser> ManageableUsers()
    {
        var customerArea = UserKind.Customer.ToString();
        var staff = _db.Users.Where(u => !_db.UserRoles.Any(ur => ur.UserId == u.Id
            && _db.Roles.Any(r => r.Id == ur.RoleId && r.ModuleArea == customerArea)));
        if (_caller.IsPlatformScope)
        {
            return staff;
        }

        // No tenant and no platform scope: nothing (fail closed).
        var tenantId = _caller.TenantId;
        return tenantId is null
            ? staff.Where(_ => false)
            : staff.Where(u => u.TenantId == tenantId);
    }

    public bool IsSelf(Guid userId) =>
        string.Equals(_caller.UserId, userId.ToString(), StringComparison.OrdinalIgnoreCase);

    /// <summary>
    /// Checks a requested role and override set for <paramref name="userId"/>.
    /// Returns validation errors keyed by request field; empty means allowed.
    /// </summary>
    public async Task<Dictionary<string, string[]>> ValidateAsync(
        Guid userId,
        IReadOnlyCollection<Guid> targetRoleIds,
        IReadOnlyDictionary<int, bool> targetOverrides,
        CancellationToken cancellationToken)
    {
        var errors = new Dictionary<string, string[]>();

        var currentRoleIds = await _db.UserRoles.Where(ur => ur.UserId == userId)
            .Select(ur => ur.RoleId).ToListAsync(cancellationToken).ConfigureAwait(false);
        var changedRoleIds = currentRoleIds.Except(targetRoleIds).Concat(targetRoleIds.Except(currentRoleIds)).ToList();

        var changedSystemRoles = await _db.Roles
            .Where(r => changedRoleIds.Contains(r.Id) && r.IsSystemRole)
            .Select(r => new { r.Id, r.Name })
            .ToListAsync(cancellationToken).ConfigureAwait(false);

        if (changedSystemRoles.Count > 0 && !_caller.IsPlatformScope)
        {
            errors["roleIds"] = ["Only platform administrators can assign or remove system roles."];
            return errors;
        }

        var superAdminRemoved = changedSystemRoles.FirstOrDefault(r =>
            r.Name == SystemRoles.SuperAdministrator && !targetRoleIds.Contains(r.Id));
        if (superAdminRemoved is not null)
        {
            var otherActiveSuperAdmins = await _db.UserRoles
                .Where(ur => ur.RoleId == superAdminRemoved.Id && ur.UserId != userId)
                .Join(_db.Users.Where(u => u.IsActive), ur => ur.UserId, u => u.Id, (ur, _) => ur.UserId)
                .AnyAsync(cancellationToken).ConfigureAwait(false);
            if (!otherActiveSuperAdmins)
            {
                errors["roleIds"] = ["The last active Super Administrator can't lose that role."];
                return errors;
            }
        }

        if (_caller.IsPlatformScope)
        {
            return errors;
        }

        // The user's resulting permissions: from the target roles, plus granted
        // overrides, minus denied overrides. The caller must hold every one of them.
        var fromRoles = await _db.RolePermissions
            .Where(rp => targetRoleIds.Contains(rp.RoleId))
            .Select(rp => rp.PermissionId)
            .ToListAsync(cancellationToken).ConfigureAwait(false);
        var resulting = fromRoles
            .Concat(targetOverrides.Where(o => o.Value).Select(o => o.Key))
            .Except(targetOverrides.Where(o => !o.Value).Select(o => o.Key))
            .ToHashSet();

        var names = await _db.Permissions
            .Where(p => resulting.Contains(p.Id))
            .Select(p => p.Name)
            .ToListAsync(cancellationToken).ConfigureAwait(false);
        var notHeld = names.Where(n => !_caller.HasPermission(n)).OrderBy(n => n, StringComparer.Ordinal).ToList();
        if (notHeld.Count > 0)
        {
            errors["roleIds"] = [$"You can only grant permissions you hold yourself. Not held: {string.Join(", ", notHeld)}"];
        }

        return errors;
    }
}
