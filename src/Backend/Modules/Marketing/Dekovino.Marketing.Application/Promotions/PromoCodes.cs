using System.Globalization;
using Dekovino.BuildingBlocks.Abstractions.Persistence;
using Dekovino.BuildingBlocks.Abstractions.Specifications;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.BuildingBlocks.Abstractions.Values;
using Dekovino.Marketing.Contracts;
using Dekovino.Marketing.Domain.Promotions;

namespace Dekovino.Marketing.Application.Promotions;

/// <summary>A client's valid promo codes for one product (customers have no tenant, so the client is named).</summary>
internal sealed class ProductPromoCodesSpec : Specification<Promotion>
{
    public ProductPromoCodesSpec(Guid clientId, Guid productId, DateOnly today, string? code = null)
    {
        AddCriteria(p => !p.IsDeleted && p.Kind == PromotionKind.PromoCode && p.TenantId == clientId && p.ProductId == productId && p.ValidTill >= today);
        if (code is not null)
        {
            AddCriteria(p => p.Name == code);
        }

        AddOrderBy(p => p.Name);
        ApplyIgnoreQueryFilters();
        ApplyNoTracking();
    }
}

/// <summary>
/// Promo codes at checkout. The code the customer types is the promo code's name. A percentage
/// code takes that share of the amount; an amount code takes that many rupees. A code that would
/// take the whole amount doesn't apply. Its condition (e.g. "Minimum 10 sheets") is shown, not
/// enforced, until the discount rules are agreed (stakeholder question 19).
/// </summary>
internal sealed class PromoCodes(IReadRepository<Promotion> promotions, IBusinessCalendar calendar) : IPromoCodes
{
    public async Task<IReadOnlyList<PromoOffer>> ForProductAsync(Guid clientId, Guid productId, CancellationToken cancellationToken = default) =>
        (await promotions.ListAsync(new ProductPromoCodesSpec(clientId, productId, calendar.Today), cancellationToken).ConfigureAwait(false))
            .Select(p => new PromoOffer(p.Name, p.Discount.Type.ToString(), p.Discount.Value, p.Condition, p.ValidTill))
            .ToList();

    public async Task<PromoDiscount?> ApplyAsync(Guid clientId, Guid productId, string code, decimal amount, CancellationToken cancellationToken = default)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(code);
        var promotion = (await promotions.ListAsync(new ProductPromoCodesSpec(clientId, productId, calendar.Today, code.Trim()), cancellationToken)
            .ConfigureAwait(false)).FirstOrDefault();
        if (promotion is null || amount <= 0)
        {
            return null;
        }

        var discount = promotion.Discount.Type == DiscountType.Percentage
            ? decimal.Round(amount * promotion.Discount.Value / 100m, 2, MidpointRounding.AwayFromZero)
            : promotion.Discount.Value;
        return discount <= 0 || discount >= amount
            ? null
            : new PromoDiscount(promotion.Name.ToUpper(CultureInfo.InvariantCulture), discount, promotion.Condition);
    }
}
