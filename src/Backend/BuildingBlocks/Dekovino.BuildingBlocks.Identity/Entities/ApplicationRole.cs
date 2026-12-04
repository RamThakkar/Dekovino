using Microsoft.AspNetCore.Identity;

namespace Dekovino.BuildingBlocks.Identity.Entities;

/// <summary>
/// A role is a named bundle of permissions (e.g. "Dealer Admin"). Users are
/// assigned roles; roles grant permissions. Roles may be tied to a module area
/// for grouping in the Access Management UI.
/// </summary>
public sealed class ApplicationRole : IdentityRole<Guid>
{
    public string? Description { get; set; }

    /// <summary>Optional module area this role primarily belongs to (for UI grouping).</summary>
    public string? ModuleArea { get; set; }

    /// <summary>Built-in roles cannot be deleted/renamed via the UI.</summary>
    public bool IsSystemRole { get; set; }

    public ICollection<ApplicationUserRole> UserRoles { get; set; } = [];

    public ICollection<RolePermission> RolePermissions { get; set; } = [];
}

/// <summary>Join entity for user↔role (Identity needs an explicit type for navigations).</summary>
public sealed class ApplicationUserRole : IdentityUserRole<Guid>
{
    public ApplicationUser User { get; set; } = null!;
    public ApplicationRole Role { get; set; } = null!;
}

/// <summary>Names of the built-in roles created by the identity seeder.</summary>
public static class SystemRoles
{
    public const string SuperAdministrator = "Super Administrator";
}
