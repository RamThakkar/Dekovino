using Dekovino.Access.Application;
using Dekovino.Access.Application.Accounts;
using Dekovino.BuildingBlocks.Identity.Entities;
using Dekovino.BuildingBlocks.Identity.Persistence;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Dekovino.Access.Infrastructure.Accounts;

/// <summary>
/// Keeps the roles of <c>Access:UserRoles</c> in step with configuration: each exists
/// and carries exactly its configured permissions. Runs at startup (so client and dealer
/// accounts created by onboarding get their portal permissions too) and whenever a
/// user is given a role.
/// </summary>
internal sealed class ConfiguredRoles : IRoleSync
{
    private readonly RoleManager<ApplicationRole> _roles;
    private readonly PlatformIdentityDbContext _db;
    private readonly AccessOptions _options;

    public ConfiguredRoles(RoleManager<ApplicationRole> roles, PlatformIdentityDbContext db, IOptions<AccessOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        _roles = roles;
        _db = db;
        _options = options.Value;
    }

    public async Task SyncAsync(CancellationToken cancellationToken = default)
    {
        foreach (var option in _options.UserRoles)
        {
            await EnsureAsync(option, cancellationToken).ConfigureAwait(false);
        }

        if (_options.CustomerRole is { } customer)
        {
            await EnsureAsync(customer, cancellationToken).ConfigureAwait(false);
        }
    }

    /// <summary>Creates the role if missing and sets its permissions to the configured ones; returns its name.</summary>
    public async Task<string> EnsureAsync(UserRoleOption option, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(option);
        var role = await _roles.FindByNameAsync(option.Name).ConfigureAwait(false);
        if (role is null)
        {
            role = new ApplicationRole
            {
                Name = option.Name,
                ModuleArea = option.Kind.ToString(),
                Description = option.Kind == UserKind.Customer
                    ? "Customer accounts (created by the customer app's sign-in)."
                    : $"Assignable in User Management ({option.Kind}).",
            };
            var created = await _roles.CreateAsync(role).ConfigureAwait(false);
            if (!created.Succeeded)
            {
                throw new InvalidOperationException(
                    $"Role '{option.Name}' from Access:UserRoles could not be created: {string.Join(" ", created.Errors.Select(e => e.Description))}");
            }
        }

        var wanted = option.Permissions.ToList();
        var current = await _db.RolePermissions.Where(rp => rp.RoleId == role.Id).ToListAsync(cancellationToken).ConfigureAwait(false);
        var wantedIds = await _db.Permissions.Where(p => wanted.Contains(p.Name)).Select(p => p.Id).ToListAsync(cancellationToken).ConfigureAwait(false);

        var stale = current.Where(rp => !wantedIds.Contains(rp.PermissionId)).ToList();
        var missing = wantedIds.Where(id => current.TrueForAll(rp => rp.PermissionId != id)).ToList();
        if (stale.Count > 0 || missing.Count > 0)
        {
            _db.RolePermissions.RemoveRange(stale);
            _db.RolePermissions.AddRange(missing.Select(id => new RolePermission { RoleId = role.Id, PermissionId = id }));
            await _db.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        }

        return option.Name;
    }
}
