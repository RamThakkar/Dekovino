namespace Dekovino.BuildingBlocks.Abstractions.Security;

/// <summary>
/// Ambient information about the caller for the current request/scope. Populated
/// from the authenticated principal at the API boundary and consumed by auditing,
/// tenant filtering and authorization. In background jobs it represents the
/// system/service identity.
/// </summary>
public interface ICurrentUser
{
    /// <summary>Stable user identifier, or null for anonymous/guest callers.</summary>
    string? UserId { get; }

    /// <summary>Display name or email for audit readability; may be null.</summary>
    string? UserName { get; }

    /// <summary>True when the request is authenticated.</summary>
    bool IsAuthenticated { get; }

    /// <summary>
    /// The tenant (Client) the request is scoped to, or null when the request is
    /// cross-tenant (e.g. Super Admin) or has no tenant context.
    /// </summary>
    Guid? TenantId { get; }

    /// <summary>
    /// True only for callers explicitly allowed to work across every tenant
    /// (platform staff, the background worker). Tenant-owned data is filtered to
    /// <see cref="TenantId"/> for everyone else; a caller with neither a tenant nor
    /// platform scope sees no tenant-owned rows (fail closed).
    /// </summary>
    bool IsPlatformScope { get; }

    bool IsInRole(string role);

    bool HasPermission(string permission);
}
