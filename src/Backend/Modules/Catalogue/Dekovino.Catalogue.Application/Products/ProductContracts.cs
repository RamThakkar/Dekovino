using Dekovino.BuildingBlocks.Abstractions.Values;
using Dekovino.Catalogue.Application.Categories;
using Dekovino.Catalogue.Application.Common;
using Dekovino.Catalogue.Contracts;
using Dekovino.Catalogue.Domain;

namespace Dekovino.Catalogue.Application.Products;

/// <summary>A product as the Products screen (gallery, table and form) shows it.</summary>
public sealed record ProductDto(
    Guid Id,
    string Code,
    Guid ClientId,
    CategoryDto? Category,
    BrandRef? Brand,
    CatalogueRef? Catalogue,
    string Name,
    string DesignCode,
    string Group,
    string? Description,
    string? Dimensions,
    IReadOnlyList<string> Finishes,
    int? Quantity,
    DiscountType? DiscountType,
    decimal? DiscountValue,
    PublicationStatus Status,
    Uri ImageUrl,
    Uri? ThumbnailUrl,
    Uri? FullSheetUrl,
    DateTimeOffset UpdatedAtUtc);

public enum ProductSort
{
    Name = 0,
    Newest = 1,
    DesignCode = 2,
}

public sealed record SearchProductsQuery(
    Guid ClientId,
    Guid? CategoryId,
    Guid? BrandId,
    Guid? CatalogueId,
    PublicationStatus? Status,
    string? Group,
    string? Search,
    ProductSort Sort,
    int PageNumber,
    int PageSize);

/// <summary>
/// Create or edit a product. On create <see cref="ImageUploadKey"/> is required
/// (purpose <c>product-image</c>); on edit it replaces the image only when sent.
/// A discount needs both <see cref="DiscountType"/> and <see cref="DiscountValue"/>.
/// </summary>
public sealed record SaveProductRequest(
    Guid CategoryId,
    Guid BrandId,
    Guid? CatalogueId,
    string Name,
    string DesignCode,
    string? Group,
    string? Description,
    string? Dimensions,
    IReadOnlyList<string>? Finishes,
    int? Quantity,
    DiscountType? DiscountType,
    decimal? DiscountValue,
    PublicationStatus Status,
    string? ImageUploadKey,
    string? ThumbnailUploadKey,
    string? FullSheetUploadKey = null);
