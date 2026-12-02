using Dekovino.BuildingBlocks.Abstractions.Values;
using Dekovino.Marketing.Domain.Promotions;

namespace Dekovino.Marketing.Application.Promotions;

/// <summary>An id with its display name (the portal shows names next to each choice).</summary>
public sealed record NamedRef(Guid Id, string? Name);

/// <summary>A promo code or discounted range as the list and form show it.</summary>
public sealed record PromotionDto(
    Guid Id,
    string Code,
    PromotionKind Kind,
    string Name,
    DiscountType DiscountType,
    decimal DiscountValue,
    DateOnly ValidTill,
    string? Condition,
    PromotionState Status,
    NamedRef Client,
    NamedRef Category,
    NamedRef Brand,
    NamedRef Product,
    NamedRef? Catalogue,
    DateTimeOffset UpdatedAtUtc);

public sealed record SearchPromotionsQuery(
    PromotionKind Kind,
    Guid? ClientId,
    PromotionState? Status,
    string? Search,
    int PageNumber,
    int PageSize);

/// <summary>
/// Create or edit a promo code / discounted range. Product (and e-catalogue, required
/// for ranges) must belong to the chosen client, category and brand.
/// </summary>
public sealed record SavePromotionRequest(
    Guid ClientId,
    string Name,
    DiscountType DiscountType,
    decimal DiscountValue,
    DateOnly ValidTill,
    string? Condition,
    Guid CategoryId,
    Guid BrandId,
    Guid ProductId,
    Guid? CatalogueId);
