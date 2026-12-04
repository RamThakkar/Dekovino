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

    /// <summary>
    /// The user's id in their role's own numbering, as User Management shows it:
    /// a client code for client staff, a dealer code for dealer staff, an employee id
    /// for employees and designers.
    /// </summary>
    public string? ReferenceId { get; set; }

    /// <summary>WhatsApp number (normalised: optional + and digits). Dealers' sign-in mobile is PhoneNumber.</summary>
    public string? WhatsAppNumber { get; set; }

    /// <summary>
    /// Last day (business calendar) the account may sign in; null = no end date.
    /// Set from a client's or dealer's access validity.
    /// </summary>
    public DateOnly? AccessExpiresOn { get; set; }

    public DateTimeOffset CreatedAtUtc { get; set; }

    public DateTimeOffset? LastLoginAtUtc { get; set; }

    /// <summary>
    /// The password was set by someone else (e.g. Admin's temporary dealer password) and must
    /// be changed before the account can do anything: its tokens carry no permissions until then.
    /// </summary>
    public bool MustChangePassword { get; set; }

    public ICollection<ApplicationUserRole> UserRoles { get; set; } = [];

    /// <summary>True when the account is active and its access has not ended.</summary>
    public bool CanSignIn(DateOnly today) => IsActive && (AccessExpiresOn is null || AccessExpiresOn >= today);

    /// <summary>Per-user permission overrides (grant or deny), layered over role permissions.</summary>
    public ICollection<UserPermission> UserPermissions { get; set; } = [];
}
