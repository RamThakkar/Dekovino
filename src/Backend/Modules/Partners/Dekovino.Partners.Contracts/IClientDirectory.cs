namespace Dekovino.Partners.Contracts;

/// <summary>A client (tenant) as other modules see it. <see cref="Mobile"/> is the sales (direct order) number.</summary>
public sealed record ClientRef(Guid Id, string Code, string Name, string? Email = null, string? Mobile = null);

/// <summary>Read access to clients for other modules (e.g. Catalogue checks a brand's client).</summary>
public interface IClientDirectory
{
    /// <summary>The client, or null when it doesn't exist or was removed.</summary>
    Task<ClientRef?> FindAsync(Guid clientId, CancellationToken cancellationToken = default);

    /// <summary>The client with this code (e.g. CLI-0001), case-insensitive.</summary>
    Task<ClientRef?> FindByCodeAsync(string code, CancellationToken cancellationToken = default);

    /// <summary>The existing clients among <paramref name="clientIds"/>.</summary>
    Task<IReadOnlyList<ClientRef>> FindManyAsync(IReadOnlyCollection<Guid> clientIds, CancellationToken cancellationToken = default);

    /// <summary>The clients customers can buy from on <paramref name="today"/>: active and within their access period.</summary>
    Task<IReadOnlyList<Guid>> ActiveIdsAsync(DateOnly today, CancellationToken cancellationToken = default);
}
