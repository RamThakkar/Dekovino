namespace Dekovino.BuildingBlocks.Abstractions.Security;

/// <summary>
/// Lets a caller without a tenant of its own (a customer, or an anonymous payment webhook) act
/// within one client's data for a short, explicit step: placing an order or an enquiry for that
/// client's product, or recording a payment on that client's order. While entered,
/// <see cref="ICurrentUser.TenantId"/> is that client, so the tenant filter and the write guard
/// apply as for the client's own users. Never used for callers that have a tenant.
/// </summary>
public interface ITenantScope
{
    /// <summary>The tenant entered, or null.</summary>
    Guid? TenantId { get; }

    /// <summary>Acts within <paramref name="tenantId"/> until the returned scope is disposed.</summary>
    /// <exception cref="UnauthorizedAccessException">The caller has a tenant of its own, or a scope is already entered.</exception>
    IDisposable Enter(Guid tenantId);
}
