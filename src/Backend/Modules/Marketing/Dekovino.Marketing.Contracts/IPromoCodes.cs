namespace Dekovino.Marketing.Contracts;

/// <summary>A promo code the customer can use on an order. <see cref="DiscountType"/> is <c>Percentage</c> or <c>Amount</c>.</summary>
public sealed record PromoOffer(string Code, string DiscountType, decimal DiscountValue, string? Condition, DateOnly ValidTill);

/// <summary>A promo code applied to an amount: what it takes off.</summary>
public sealed record PromoDiscount(string Code, decimal Discount, string? Condition);

/// <summary>Promo codes for checkout. A code belongs to one client and one product, and works until its valid-till date.</summary>
public interface IPromoCodes
{
    /// <summary>The valid codes for a client's product, today.</summary>
    Task<IReadOnlyList<PromoOffer>> ForProductAsync(Guid clientId, Guid productId, CancellationToken cancellationToken = default);

    /// <summary>The discount <paramref name="code"/> gives on <paramref name="amount"/>, or null when it doesn't apply.</summary>
    Task<PromoDiscount?> ApplyAsync(Guid clientId, Guid productId, string code, decimal amount, CancellationToken cancellationToken = default);
}
