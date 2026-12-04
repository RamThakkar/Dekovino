using Dekovino.BuildingBlocks.Abstractions.Security;

namespace Dekovino.Worker;

/// <summary>
/// <see cref="ICurrentUser"/> for background processing. Background jobs have no
/// HTTP principal, so changes they make are attributed to a stable "system"
/// identity in audit records. Not tenant-scoped (jobs run cross-tenant), which
/// also means the tenant global query filter is not applied for job queries.
/// </summary>
public sealed class SystemCurrentUser : ICurrentUser
{
    public const string SystemUserId = "system:worker";

    public string? UserId => SystemUserId;

    public string? UserName => "Background Worker";

    public bool IsAuthenticated => true;

    public Guid? TenantId => null;

    // Background jobs (retention, cleanup) operate across all tenants.
    public bool IsPlatformScope => true;

    public bool IsInRole(string role) => false;

    public bool HasPermission(string permission) => false;
}
