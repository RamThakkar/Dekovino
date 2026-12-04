using Dekovino.BuildingBlocks.Identity.Entities;
using Dekovino.BuildingBlocks.Identity.Options;
using Dekovino.BuildingBlocks.Identity.Persistence;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Dekovino.BuildingBlocks.Identity.Services;

/// <summary>
/// Idempotent seeding: syncs the permission catalogue from code, ensures a
/// "Super Administrator" role holding every SuperAdmin permission, and creates
/// an initial Super Admin user when the system has no users. Safe to run on every
/// startup of the migration/seed process (NOT at API startup).
/// </summary>
public sealed class IdentitySeeder
{
    private readonly PlatformIdentityDbContext _db;
    private readonly UserManager<ApplicationUser> _userManager;
    private readonly RoleManager<ApplicationRole> _roleManager;
    private readonly IdentityTokenOptions _opts;
    private readonly ILogger<IdentitySeeder> _logger;

    public IdentitySeeder(
        PlatformIdentityDbContext db,
        UserManager<ApplicationUser> userManager,
        RoleManager<ApplicationRole> roleManager,
        IOptions<IdentityTokenOptions> opts,
        ILogger<IdentitySeeder> logger)
    {
        ArgumentNullException.ThrowIfNull(opts);
        _db = db;
        _userManager = userManager;
        _roleManager = roleManager;
        _opts = opts.Value;
        _logger = logger;
    }

    public async Task SeedAsync(CancellationToken cancellationToken = default)
    {
        await SyncPermissionsAsync(cancellationToken).ConfigureAwait(false);
        var superAdminRole = await EnsureSuperAdminRoleAsync(cancellationToken).ConfigureAwait(false);
        await EnsureSeedAdminUserAsync(superAdminRole, cancellationToken).ConfigureAwait(false);
    }

    private async Task SyncPermissionsAsync(CancellationToken cancellationToken)
    {
        var existing = await _db.Permissions.Select(p => p.Name)
            .ToListAsync(cancellationToken).ConfigureAwait(false);
        var existingSet = new HashSet<string>(existing, StringComparer.Ordinal);

        var toAdd = PermissionCatalogue.GetAll()
            .Where(d => !existingSet.Contains(d.Name))
            .Select(d => new Permission { Name = d.Name, ModuleArea = d.ModuleArea })
            .ToList();

        if (toAdd.Count > 0)
        {
            _db.Permissions.AddRange(toAdd);
            await _db.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
            _logger.LogInformation("Seeded {Count} new permissions.", toAdd.Count);
        }
    }

    private async Task<ApplicationRole> EnsureSuperAdminRoleAsync(CancellationToken cancellationToken)
    {
        const string roleName = SystemRoles.SuperAdministrator;
        var role = await _roleManager.FindByNameAsync(roleName).ConfigureAwait(false);
        if (role is null)
        {
            role = new ApplicationRole
            {
                Name = roleName,
                Description = "Full platform administration.",
                ModuleArea = "SuperAdmin",
                IsSystemRole = true,
            };
            await _roleManager.CreateAsync(role).ConfigureAwait(false);
        }

        // Grant every SuperAdmin-area permission to the role (idempotent).
        var superAdminPerms = await _db.Permissions
            .Where(p => p.ModuleArea == "SuperAdmin")
            .ToListAsync(cancellationToken).ConfigureAwait(false);
        var granted = await _db.RolePermissions
            .Where(rp => rp.RoleId == role.Id)
            .Select(rp => rp.PermissionId)
            .ToListAsync(cancellationToken).ConfigureAwait(false);
        var grantedSet = granted.ToHashSet();

        var newGrants = superAdminPerms
            .Where(p => !grantedSet.Contains(p.Id))
            .Select(p => new RolePermission { RoleId = role.Id, PermissionId = p.Id })
            .ToList();
        if (newGrants.Count > 0)
        {
            _db.RolePermissions.AddRange(newGrants);
            await _db.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        }

        return role;
    }

    private async Task EnsureSeedAdminUserAsync(ApplicationRole superAdminRole, CancellationToken cancellationToken)
    {
        if (await _db.Users.AnyAsync(cancellationToken).ConfigureAwait(false))
        {
            return; // users already exist; never auto-create.
        }

        if (string.IsNullOrWhiteSpace(_opts.SeedAdminPassword))
        {
            _logger.LogWarning(
                "No users exist and IdentityTokens:SeedAdminPassword is not set — skipping seed admin creation. Set it to bootstrap the first Super Admin.");
            return;
        }

        var admin = new ApplicationUser
        {
            UserName = _opts.SeedAdminEmail,
            Email = _opts.SeedAdminEmail,
            EmailConfirmed = true,
            FullName = "Super Admin",
            IsActive = true,
            TenantId = null, // cross-tenant
            CreatedAtUtc = DateTimeOffset.UtcNow,
        };

        var result = await _userManager.CreateAsync(admin, _opts.SeedAdminPassword).ConfigureAwait(false);
        if (!result.Succeeded)
        {
            throw new InvalidOperationException(
                "Failed to create seed admin: " + string.Join("; ", result.Errors.Select(e => e.Description)));
        }

        await _userManager.AddToRoleAsync(admin, superAdminRole.Name!).ConfigureAwait(false);
        _logger.LogInformation("Seeded initial Super Admin {Email}.", _opts.SeedAdminEmail);
    }
}
