namespace Dekovino.Catalogue.Contracts;

/// <summary>A client's brand as other modules see it.</summary>
public sealed record BrandRef(Guid Id, string Code, string Name);

/// <summary>Read access to brands for other modules (e.g. Partners assigns brands to dealers).</summary>
public interface IBrandDirectory
{
    /// <summary>Those of <paramref name="brandIds"/> that exist and belong to <paramref name="clientId"/>.</summary>
    Task<IReadOnlyList<BrandRef>> GetAsync(
        Guid clientId,
        IReadOnlyCollection<Guid> brandIds,
        CancellationToken cancellationToken = default);

    /// <summary>The client's brands whose names match <paramref name="names"/> (case-insensitive), for imports.</summary>
    Task<IReadOnlyList<BrandRef>> FindByNamesAsync(
        Guid clientId,
        IReadOnlyCollection<string> names,
        CancellationToken cancellationToken = default);
}
