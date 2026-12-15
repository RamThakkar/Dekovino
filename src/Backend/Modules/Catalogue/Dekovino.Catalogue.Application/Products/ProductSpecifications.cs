using System.Linq.Expressions;
using Dekovino.BuildingBlocks.Abstractions.Specifications;
using Dekovino.BuildingBlocks.Abstractions.Values;
using Dekovino.Catalogue.Domain;
using Dekovino.Catalogue.Domain.Products;

namespace Dekovino.Catalogue.Application.Products;

/// <summary>A product list row before names and image URLs are added.</summary>
public sealed record ProductRow(
    Guid Id,
    string Code,
    Guid ClientId,
    Guid CategoryId,
    Guid BrandId,
    Guid? CatalogueId,
    string Name,
    string DesignCode,
    string Group,
    string? Description,
    string? Dimensions,
    List<string> Finishes,
    int? Quantity,
    DiscountType? DiscountType,
    decimal? DiscountValue,
    PublicationStatus Status,
    string ImageKey,
    string? ThumbnailKey,
    string? FullSheetKey,
    DateTimeOffset UpdatedAtUtc);

/// <summary>The one SQL projection of a product row (admin lists and the storefront).</summary>
internal static class ProductProjection
{
    public static readonly Expression<Func<Product, ProductRow>> Row = p => new ProductRow(
        p.Id, p.Code, p.TenantId, p.CategoryId, p.BrandId, p.CatalogueId, p.Name, p.DesignCode, p.Group,
        p.Description, p.Dimensions, p.Finishes, p.Quantity,
        p.Discount == null ? null : (DiscountType?)p.Discount.Type,
        p.Discount == null ? null : (decimal?)p.Discount.Value,
        p.Status, p.ImageKey, p.ThumbnailKey, p.FullSheetKey, p.ModifiedAtUtc ?? p.CreatedAtUtc);
}

internal sealed class SearchProductsSpec : Specification<Product, ProductRow>
{
    public SearchProductsSpec(SearchProductsQuery query)
    {
        var clientId = query.ClientId;
        AddCriteria(p => p.TenantId == clientId);

        if (query.CategoryId is { } category)
        {
            AddCriteria(p => p.CategoryId == category);
        }

        if (query.BrandId is { } brand)
        {
            AddCriteria(p => p.BrandId == brand);
        }

        if (query.CatalogueId is { } catalogue)
        {
            AddCriteria(p => p.CatalogueId == catalogue);
        }

        if (query.Status is { } status)
        {
            AddCriteria(p => p.Status == status);
        }

        if (!string.IsNullOrWhiteSpace(query.Group))
        {
            var group = query.Group.Trim();
            AddCriteria(p => p.Group == group);
        }

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = query.Search.Trim();
            AddCriteria(p => p.Name.Contains(term) || p.Code.Contains(term) || p.DesignCode.Contains(term) || p.Group.Contains(term));
        }

        switch (query.Sort)
        {
            case ProductSort.Newest:
                AddOrderByDescending(p => p.CreatedAtUtc);
                break;
            case ProductSort.DesignCode:
                AddOrderBy(p => p.DesignCode);
                break;
            default:
                AddOrderBy(p => p.Name);
                break;
        }

        AddOrderBy(p => p.Id);
        ApplySelector(ProductProjection.Row);
        ApplyNoTracking();
        ApplyPaging(query.PageNumber, query.PageSize);
    }
}

/// <summary>The distinct groups of a client's products (the group filter's options).</summary>
internal sealed class ProductGroupsSpec : Specification<Product, string>
{
    public ProductGroupsSpec(Guid clientId)
    {
        AddCriteria(p => p.TenantId == clientId);
        ApplySelector(p => p.Group);
        ApplyNoTracking();
    }
}

internal sealed class DesignCodeTakenSpec : Specification<Product>
{
    public DesignCodeTakenSpec(Guid clientId, string designCode, Guid? exceptId)
    {
        var code = designCode.Trim();
        AddCriteria(p => p.TenantId == clientId && p.DesignCode == code);
        if (exceptId is { } id)
        {
            AddCriteria(p => p.Id != id);
        }
    }
}
