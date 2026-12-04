using Dekovino.BuildingBlocks.Abstractions.Entities;
using Dekovino.BuildingBlocks.Abstractions.Errors;
using Dekovino.BuildingBlocks.Abstractions.Values;

namespace Dekovino.Marketing.Domain.Promotions;

/// <summary>The two promotion screens share one model; only the e-catalogue rule differs.</summary>
public enum PromotionKind
{
    /// <summary>"Promo codes": e-catalogue optional.</summary>
    PromoCode = 0,

    /// <summary>"Discounted range": e-catalogue required.</summary>
    DiscountedRange = 1,
}

/// <summary>Derived from the end date; never stored.</summary>
public enum PromotionState
{
    Active = 0,
    Expired = 1,
}

/// <summary>What the promotion applies to: a client's product, by category and brand, optionally in an e-catalogue.</summary>
public sealed record PromotionEligibility(Guid CategoryId, Guid BrandId, Guid ProductId, Guid? CatalogueId);

/// <summary>Editable details of a promotion.</summary>
public sealed record PromotionDetails(string Name, Discount Discount, DateOnly ValidTill, string? Condition, PromotionEligibility Eligibility);

/// <summary>
/// A promo code or discounted range of one client (tenant). Catalogue references
/// (category, brand, product, e-catalogue) are ids into the Catalogue module, checked
/// by the application service. Checkout does not apply promotions yet: eligibility
/// and stacking rules are still to be decided by the client.
/// </summary>
public sealed class Promotion : Entity, IAggregateRoot, IAuditableEntity, ISoftDeletable, ITenantOwned
{
    public const int CodeMaxLength = 32;
    public const int NameMaxLength = 150;
    public const int ConditionMaxLength = 500;

    private Promotion()
    {
        Code = string.Empty;
        Name = string.Empty;
        Discount = null!;
    }

    public Guid TenantId { get; set; }

    public Guid ClientId => TenantId;

    public PromotionKind Kind { get; private set; }

    public string Code { get; private set; }

    public string Name { get; private set; }

    public Discount Discount { get; private set; }

    public DateOnly ValidTill { get; private set; }

    /// <summary>Free-text eligibility condition shown to customers.</summary>
    public string? Condition { get; private set; }

    public Guid CategoryId { get; private set; }

    public Guid BrandId { get; private set; }

    public Guid ProductId { get; private set; }

    public Guid? CatalogueId { get; private set; }

    public DateTimeOffset CreatedAtUtc { get; set; }

    public string? CreatedBy { get; set; }

    public DateTimeOffset? ModifiedAtUtc { get; set; }

    public string? ModifiedBy { get; set; }

    public bool IsDeleted { get; set; }

    public DateTimeOffset? DeletedAtUtc { get; set; }

    public string? DeletedBy { get; set; }

    public static Promotion Create(PromotionKind kind, string code, Guid clientId, PromotionDetails details, DateOnly today)
    {
        if (clientId == Guid.Empty)
        {
            throw new DomainException("A promotion must belong to a client.", MarketingErrors.Required);
        }

        var promotion = new Promotion
        {
            Id = Guid.CreateVersion7(),
            Kind = kind,
            TenantId = clientId,
            Code = Required(code, CodeMaxLength, "Code"),
        };
        promotion.Update(details, today);
        return promotion;
    }

    public void Update(PromotionDetails details, DateOnly today)
    {
        ArgumentNullException.ThrowIfNull(details);
        ArgumentNullException.ThrowIfNull(details.Discount);
        ArgumentNullException.ThrowIfNull(details.Eligibility);

        if (details.ValidTill < today && details.ValidTill != ValidTill)
        {
            throw new DomainException("The expiry date must be today or later.", MarketingErrors.ExpiryInPast);
        }

        var e = details.Eligibility;
        if (e.CategoryId == Guid.Empty || e.BrandId == Guid.Empty || e.ProductId == Guid.Empty)
        {
            throw new DomainException("Choose a category, brand and product.", MarketingErrors.Required);
        }

        if (Kind == PromotionKind.DiscountedRange && e.CatalogueId is null)
        {
            throw new DomainException("A discounted range needs an e-catalogue.", MarketingErrors.CatalogueRequired);
        }

        Name = Required(details.Name, NameMaxLength, "Name");
        Discount = details.Discount;
        ValidTill = details.ValidTill;
        Condition = string.IsNullOrWhiteSpace(details.Condition) ? null : Required(details.Condition, ConditionMaxLength, "Condition");
        CategoryId = e.CategoryId;
        BrandId = e.BrandId;
        ProductId = e.ProductId;
        CatalogueId = e.CatalogueId;
    }

    public PromotionState State(DateOnly today) => ValidTill < today ? PromotionState.Expired : PromotionState.Active;

    private static string Required(string? value, int maxLength, string field)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            throw new DomainException($"{field} is required.", MarketingErrors.Required);
        }

        var trimmed = value.Trim();
        return trimmed.Length <= maxLength
            ? trimmed
            : throw new DomainException($"{field} must be {maxLength} characters or fewer.", MarketingErrors.TooLong);
    }
}
