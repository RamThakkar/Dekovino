namespace Dekovino.Catalogue.Contracts;

/// <summary>
/// A product as the customer's cart, wishlist and checkout see it, across every client.
/// <see cref="IsAvailable"/>: published, of an active brand and client today, so it can be ordered.
/// </summary>
public sealed record StoreProductRef(
    Guid Id,
    Guid ClientId,
    string Name,
    string DesignCode,
    Guid CategoryId,
    Guid BrandId,
    string BrandName,
    IReadOnlyList<string> Finishes,
    Uri ThumbnailUrl,
    bool IsAvailable);

/// <summary>Storefront product lookups for other modules (customer accounts, ordering).</summary>
public interface IStoreCatalogue
{
    /// <summary>The products among <paramref name="productIds"/> that exist (removed products are left out).</summary>
    Task<IReadOnlyList<StoreProductRef>> FindProductsAsync(IReadOnlyCollection<Guid> productIds, CancellationToken cancellationToken = default);
}
