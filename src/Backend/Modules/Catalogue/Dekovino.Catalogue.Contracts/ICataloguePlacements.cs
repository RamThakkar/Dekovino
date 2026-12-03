namespace Dekovino.Catalogue.Contracts;

/// <summary>Where something points into a client's catalogue (e.g. a promo code's eligibility).</summary>
public sealed record CataloguePlacement(Guid ClientId, Guid CategoryId, Guid BrandId, Guid? ProductId, Guid? CatalogueId);

/// <summary>One broken placement rule, keyed by the request field it concerns.</summary>
public sealed record PlacementProblem(string Field, string Message, string ErrorCode);

/// <summary>A product as other modules see it (orders snapshot name and brand).</summary>
public sealed record ProductRef(Guid Id, Guid ClientId, string Code, string Name, string DesignCode, Guid BrandId, string? BrandName);

/// <summary>Placement checks, names and product lookups for other modules (Marketing, Ordering).</summary>
public interface ICataloguePlacements
{
    /// <summary>
    /// Empty when the category is active, the brand is the client's and covers the
    /// category, and the product / e-catalogue (when given) belong to the same
    /// client, category and brand.
    /// </summary>
    Task<IReadOnlyList<PlacementProblem>> CheckAsync(CataloguePlacement placement, CancellationToken cancellationToken = default);

    /// <summary>Display names of any categories, brands, products or e-catalogues among <paramref name="ids"/>.</summary>
    Task<IReadOnlyDictionary<Guid, string>> NamesAsync(IReadOnlyCollection<Guid> ids, CancellationToken cancellationToken = default);

    /// <summary>The product (not removed), or null.</summary>
    Task<ProductRef?> FindProductAsync(Guid productId, CancellationToken cancellationToken = default);
}
