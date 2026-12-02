namespace Dekovino.BuildingBlocks.Abstractions.Entities;

/// <summary>
/// Entity that belongs to a specific tenant (a "Client" in this platform).
/// Row-level multi-tenancy is enforced by a global query filter keyed on
/// <see cref="TenantId"/>, so a request scoped to one tenant can never read
/// another tenant's rows through the normal repository path.
/// </summary>
public interface ITenantOwned
{
    Guid TenantId { get; set; }
}
