using Microsoft.AspNetCore.Identity;

namespace Dekovino.BuildingBlocks.Identity.Entities;

/// <summary>
/// Platform user. Extends the ASP.NET Core Identity user (GUID key) with
/// tenant scoping and basic profile/audit fields.
/// <para>
/// Effective permissions = (permissions granted by the user's roles)
/// ∪ (per-user grants) \ (per-user denies). Super Admin users have a null
/// <see cref="TenantId"/> (cross-tenant).
/// </para>
/// </summary>
public sealed class ApplicationUser : IdentityUser<Guid>
{
    public string? FullName { get; set; }

    /// <summary>Owning tenant (Client). Null = cross-tenant (e.g. Super Admin).</summary>
    public Guid? TenantId { get; set; }

    public bool IsActive { get; set; } = true;

    public DateTimeOffset CreatedAtUtc { get; set; }

    public DateTimeOffset? LastLoginAtUtc { get; set; }

    public ICollection<ApplicationUserRole> UserRoles { get; set; } = [];

    /// <summary>Per-user permission overrides (grant or deny), layered over role permissions.</summary>
    public ICollection<UserPermission> UserPermissions { get; set; } = [];
}
