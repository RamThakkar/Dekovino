namespace Dekovino.BuildingBlocks.Identity.Entities;

/// <summary>
/// A persisted permission in the catalogue (seeded from the Security
/// Permissions constants). Stored so the Access Management UI can list/group
/// them and so grants reference a stable row.
/// </summary>
public sealed class Permission
{
    public int Id { get; set; }

    /// <summary>Canonical name, e.g. "SuperAdmin.Pincodes.Manage".</summary>
    public required string Name { get; set; }

    /// <summary>Module area the permission belongs to (SuperAdmin/Client/Dealer/Designer/EndUser).</summary>
    public required string ModuleArea { get; set; }

    public string? Description { get; set; }

    public ICollection<RolePermission> RolePermissions { get; set; } = [];
}

/// <summary>Role → Permission grant.</summary>
public sealed class RolePermission
{
    public Guid RoleId { get; set; }
    public ApplicationRole Role { get; set; } = null!;

    public int PermissionId { get; set; }
    public Permission Permission { get; set; } = null!;
}

/// <summary>
/// Per-user permission override. <see cref="IsGranted"/> = true adds a permission
/// not covered by roles; false explicitly DENIES one that a role would grant
/// (deny wins). This powers fine-grained per-user access in the UI.
/// </summary>
public sealed class UserPermission
{
    public Guid UserId { get; set; }
    public ApplicationUser User { get; set; } = null!;

    public int PermissionId { get; set; }
    public Permission Permission { get; set; } = null!;

    public bool IsGranted { get; set; }
}
