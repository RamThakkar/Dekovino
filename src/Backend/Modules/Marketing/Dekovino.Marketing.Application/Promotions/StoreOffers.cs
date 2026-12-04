using Dekovino.BuildingBlocks.Abstractions.Persistence;
using Dekovino.BuildingBlocks.Abstractions.Specifications;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.BuildingBlocks.Abstractions.Values;
using Dekovino.Catalogue.Contracts;
using Dekovino.Marketing.Domain.Promotions;

namespace Dekovino.Marketing.Application.Promotions;

/// <summary>
/// An offer on the storefront ("Promotions &amp; offers"). For a promo code, <see cref="Name"/>
/// is the code the customer types at payment; a discounted range applies to its catalogue.
/// </summary>
public sealed record StoreOfferDto(
    Guid Id,
    PromotionKind Kind,
    string Name,
    DiscountType DiscountType,
    decimal DiscountValue,
    DateOnly ValidTill,
    string? Condition,
    Guid CategoryId,
    Guid BrandId,
    string BrandName,
    Guid ProductId,
    string ProductName,
    Guid? CatalogueId);

/// <summary>Valid offers of every client (customers have no tenant, so the tenant filter is ignored; removed offers stay hidden).</summary>
internal sealed class ValidOffersSpec : Specification<Promotion>
{
    public ValidOffersSpec(DateOnly today, PromotionKind? kind)
    {
        AddCriteria(p => !p.IsDeleted && p.ValidTill >= today);
        if (kind is { } k)
        {
            AddCriteria(p => p.Kind == k);
        }

        AddOrderBy(p => p.ValidTill);
        AddOrderBy(p => p.Name);
        AddOrderBy(p => p.Id);
        ApplyIgnoreQueryFilters();
        ApplyNoTracking();
    }
}

/// <summary>The storefront's offers: valid today, on a product that can be bought.</summary>
public sealed class StoreOfferService
{
    private readonly IReadRepository<Promotion> _promotions;
    private readonly IStoreCatalogue _catalogue;
    private readonly IBusinessCalendar _calendar;

    public StoreOfferService(IReadRepository<Promotion> promotions, IStoreCatalogue catalogue, IBusinessCalendar calendar)
    {
        _promotions = promotions;
        _catalogue = catalogue;
        _calendar = calendar;
    }

    public async Task<IReadOnlyList<StoreOfferDto>> ListAsync(PromotionKind? kind, Guid? brandId, CancellationToken cancellationToken = default)
    {
        var offers = (await _promotions.ListAsync(new ValidOffersSpec(_calendar.Today, kind), cancellationToken).ConfigureAwait(false))
            .Where(o => brandId is null || o.BrandId == brandId)
            .ToList();
        var products = (await _catalogue.FindProductsAsync(offers.Select(o => o.ProductId).Distinct().ToList(), cancellationToken).ConfigureAwait(false))
            .Where(p => p.IsAvailable)
            .ToDictionary(p => p.Id);

        return offers
            .Where(o => products.ContainsKey(o.ProductId))
            .Select(o =>
            {
                var product = products[o.ProductId];
                return new StoreOfferDto(
                    o.Id, o.Kind, o.Name, o.Discount.Type, o.Discount.Value, o.ValidTill, o.Condition,
                    o.CategoryId, o.BrandId, product.BrandName, o.ProductId, product.Name, o.CatalogueId);
            })
            .ToList();
    }
}
