namespace Dekovino.Catalogue.Contracts;

/// <summary>Where something points into a client's catalogue (e.g. a promo code's eligibility).</summary>
public sealed record CataloguePlacement(Guid ClientId, Guid CategoryId, Guid BrandId, Guid? ProductId, Guid? CatalogueId);

/// <summary>One broken placement rule, keyed by the request field it concerns.</summary>
public sealed record PlacementProblem(string Field, string Message, string ErrorCode);

/// <summary>Placement checks and names for other modules (Marketing).</summary>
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
}
