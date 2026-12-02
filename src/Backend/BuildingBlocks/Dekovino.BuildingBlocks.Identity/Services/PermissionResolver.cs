using Dekovino.BuildingBlocks.Identity.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Dekovino.BuildingBlocks.Identity.Services;

/// <inheritdoc />
public sealed class PermissionResolver : IPermissionResolver
{
    private readonly PlatformIdentityDbContext _db;

    public PermissionResolver(PlatformIdentityDbContext db) => _db = db;

    public async Task<IReadOnlyCollection<string>> GetEffectivePermissionsAsync(
        Guid userId, CancellationToken cancellationToken = default)
    {
        // Permissions granted via the user's roles.
        var rolePerms = await _db.UserRoles
            .Where(ur => ur.UserId == userId)
            .Join(_db.RolePermissions, ur => ur.RoleId, rp => rp.RoleId, (ur, rp) => rp.PermissionId)
            .Join(_db.Permissions, pid => pid, p => p.Id, (pid, p) => p.Name)
            .Distinct()
            .ToListAsync(cancellationToken)
            .ConfigureAwait(false);

        // Per-user overrides.
        var overrides = await _db.UserPermissions
            .Where(up => up.UserId == userId)
            .Select(up => new { up.Permission.Name, up.IsGranted })
            .ToListAsync(cancellationToken)
            .ConfigureAwait(false);

        var effective = new HashSet<string>(rolePerms, StringComparer.Ordinal);
        foreach (var o in overrides)
        {
            if (o.IsGranted)
            {
                effective.Add(o.Name);
            }
            else
            {
                effective.Remove(o.Name); // explicit deny wins
            }
        }

        return effective;
    }
}
