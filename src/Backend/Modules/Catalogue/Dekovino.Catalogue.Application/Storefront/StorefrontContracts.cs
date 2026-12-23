using Dekovino.BuildingBlocks.Abstractions.Values;

namespace Dekovino.Catalogue.Application.Storefront;

// What guests and customers see: only published products of active brands of active clients,
// in active categories. Prices are quoted per order (the fulfiller confirms the total), so a
// product shows its discount but no price ("Price on request").

public sealed record StoreNamedRef(Guid Id, string Name);

/// <summary>A category tile: how many brands and products can be browsed in it.</summary>
public sealed record StoreCategoryDto(Guid Id, string Slug, string Name, int BrandCount, int ProductCount, Uri? ThumbnailUrl = null);

/// <summary>Featured: brands with an e-catalogue first, then A to Z. Name: A to Z.</summary>
public enum StoreBrandSort
{
    Featured = 0,
    Name = 1,
}

public sealed record StoreBrandDto(
    Guid Id, string Name, IReadOnlyList<Guid> CategoryIds, Uri? ThumbnailUrl, int ProductCount, int CatalogueCount);

public sealed record StoreCatalogueDto(Guid Id, string Name, Guid CategoryId, StoreNamedRef Brand, long SizeBytes, Uri DownloadUrl);

public enum StoreProductSort
{
    Name = 0,
    NameDescending = 1,
    Newest = 2,
}

/// <summary>The storefront grid's filters. <see cref="Finish"/> matches one texture/finish; <see cref="DiscountedOnly"/>: offers only.</summary>
public sealed record StoreProductsQuery(
    Guid? CategoryId,
    Guid? BrandId,
    Guid? CatalogueId,
    string? Group,
    string? Finish,
    bool DiscountedOnly,
    string? Search,
    StoreProductSort Sort,
    int PageNumber,
    int PageSize);

/// <summary>
/// A product card. <see cref="ImageUrl"/> is the full-sheet view and <see cref="ThumbnailUrl"/>
/// the close-up sample (the full sheet when there is none). <see cref="InStock"/>: no stock
/// count, or some left.
/// </summary>
public sealed record StoreProductDto(
    Guid Id,
    string Name,
    string DesignCode,
    string Group,
    StoreNamedRef Category,
    StoreNamedRef Brand,
    Guid? CatalogueId,
    string? Dimensions,
    IReadOnlyList<string> Finishes,
    DiscountType? DiscountType,
    decimal? DiscountValue,
    bool InStock,
    Uri ImageUrl,
    Uri ThumbnailUrl,
    Uri? FullSheetUrl = null);

/// <summary>The product page: the card, its description, its brand e-catalogue and related samples.</summary>
public sealed record StoreProductDetailDto(StoreProductDto Product, string? Description, StoreCatalogueDto? Catalogue, IReadOnlyList<StoreProductDto> Related);

/// <summary>The filter options of the products matching a category and/or brand.</summary>
public sealed record StoreFiltersDto(IReadOnlyList<string> Groups, IReadOnlyList<string> Finishes);
