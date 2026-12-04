using Dekovino.BuildingBlocks.Abstractions.Specifications;
using Dekovino.BuildingBlocks.Abstractions.Values;
using Dekovino.Catalogue.Domain;
using Dekovino.Catalogue.Domain.Brands;
using Dekovino.Catalogue.Domain.ECatalogues;
using Dekovino.Catalogue.Domain.Products;

namespace Dekovino.Catalogue.Application.Storefront;

// The storefront reads every client's catalogue (guests and customers have no tenant), so these
// specifications ignore the tenant filter and re-apply "not removed" themselves. They only read.

/// <summary>A brand customers can buy from.</summary>
public sealed record StoreBrandRow(Guid Id, Guid ClientId, string Name, List<Guid> CategoryIds, string? ThumbnailKey);

/// <summary>An available product before names and image URLs are added.</summary>
public sealed record StoreProductRow(
    Guid Id,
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
    string ImageKey,
    string? ThumbnailKey);

/// <summary>Where an available product sits, for category and brand counts and the filter options.</summary>
public sealed record StorePlacementRow(Guid CategoryId, Guid BrandId, string Group, List<string> Finishes);

/// <summary>Active brands of the given (active) clients whose access period covers <c>today</c>.</summary>
internal sealed class OpenBrandsSpec : Specification<Brand, StoreBrandRow>
{
    public OpenBrandsSpec(IReadOnlyCollection<Guid> clientIds, DateOnly today)
    {
        AddCriteria(b => !b.IsDeleted && b.Status == BrandStatus.Active && b.AccessValidTill >= today && clientIds.Contains(b.TenantId));
        AddOrderBy(b => b.Name);
        AddOrderBy(b => b.Id);
        ApplySelector(b => new StoreBrandRow(b.Id, b.TenantId, b.Name, b.Categories.Select(c => c.CategoryId).ToList(), b.ThumbnailKey));
        ApplyIgnoreQueryFilters();
        ApplyNoTracking();
    }
}

/// <summary>Names of brands whatever their state (for saved items no longer on sale).</summary>
internal sealed class BrandNamesSpec : Specification<Brand, StoreNamedRef>
{
    public BrandNamesSpec(IReadOnlyCollection<Guid> ids)
    {
        AddCriteria(b => ids.Contains(b.Id));
        ApplySelector(b => new StoreNamedRef(b.Id, b.Name));
        ApplyIgnoreQueryFilters();
        ApplyNoTracking();
    }
}

/// <summary>The filters every storefront product query shares: published, of an open brand, in an active category.</summary>
internal static class StoreProductCriteria
{
    public static System.Linq.Expressions.Expression<Func<Product, bool>> Available(
        IReadOnlyCollection<Guid> brandIds, IReadOnlyCollection<Guid> categoryIds) =>
        p => !p.IsDeleted && p.Status == PublicationStatus.Published && brandIds.Contains(p.BrandId) && categoryIds.Contains(p.CategoryId);
}

/// <summary>The storefront product grid: filters, search, sort and paging.</summary>
internal sealed class StoreProductsSpec : Specification<Product, StoreProductRow>
{
    public StoreProductsSpec(StoreProductsQuery query, IReadOnlyCollection<Guid> brandIds, IReadOnlyCollection<Guid> categoryIds)
    {
        AddCriteria(StoreProductCriteria.Available(brandIds, categoryIds));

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

        if (!string.IsNullOrWhiteSpace(query.Group))
        {
            var group = query.Group.Trim();
            AddCriteria(p => p.Group == group);
        }

        if (!string.IsNullOrWhiteSpace(query.Finish))
        {
            var finish = query.Finish.Trim();
            AddCriteria(p => p.Finishes.Contains(finish));
        }

        if (query.DiscountedOnly)
        {
            AddCriteria(p => p.Discount != null);
        }

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = query.Search.Trim();
            AddCriteria(p => p.Name.Contains(term) || p.DesignCode.Contains(term) || p.Group.Contains(term));
        }

        switch (query.Sort)
        {
            case StoreProductSort.NameDescending:
                AddOrderByDescending(p => p.Name);
                break;
            case StoreProductSort.Newest:
                AddOrderByDescending(p => p.CreatedAtUtc);
                break;
            default:
                AddOrderBy(p => p.Name);
                break;
        }

        AddOrderBy(p => p.Id);
        ApplySelector(StoreProductProjection.Row);
        ApplyIgnoreQueryFilters();
        ApplyNoTracking();
        ApplyPaging(query.PageNumber, query.PageSize);
    }
}

/// <summary>Available products by id (product page, related samples, cart and wishlist).</summary>
internal sealed class StoreProductsByIdSpec : Specification<Product, StoreProductRow>
{
    public StoreProductsByIdSpec(IReadOnlyCollection<Guid> ids, IReadOnlyCollection<Guid> brandIds, IReadOnlyCollection<Guid> categoryIds)
    {
        AddCriteria(StoreProductCriteria.Available(brandIds, categoryIds));
        AddCriteria(p => ids.Contains(p.Id));
        ApplySelector(StoreProductProjection.Row);
        ApplyIgnoreQueryFilters();
        ApplyNoTracking();
    }
}

/// <summary>Products by id whatever their state (to show a saved item that is no longer available).</summary>
internal sealed class AnyProductsByIdSpec : Specification<Product, StoreProductRow>
{
    public AnyProductsByIdSpec(IReadOnlyCollection<Guid> ids)
    {
        AddCriteria(p => !p.IsDeleted && ids.Contains(p.Id));
        ApplySelector(StoreProductProjection.Row);
        ApplyIgnoreQueryFilters();
        ApplyNoTracking();
    }
}

/// <summary>Other available products of a brand ("Related samples").</summary>
internal sealed class RelatedProductsSpec : Specification<Product, StoreProductRow>
{
    public RelatedProductsSpec(Guid brandId, Guid exceptId, int take, IReadOnlyCollection<Guid> brandIds, IReadOnlyCollection<Guid> categoryIds)
    {
        AddCriteria(StoreProductCriteria.Available(brandIds, categoryIds));
        AddCriteria(p => p.BrandId == brandId && p.Id != exceptId);
        AddOrderBy(p => p.Name);
        AddOrderBy(p => p.Id);
        ApplySelector(StoreProductProjection.Row);
        ApplyIgnoreQueryFilters();
        ApplyNoTracking();
        ApplyPaging(1, take);
    }
}

/// <summary>Placement of every available product (optionally of one category or brand).</summary>
internal sealed class StorePlacementsSpec : Specification<Product, StorePlacementRow>
{
    public StorePlacementsSpec(IReadOnlyCollection<Guid> brandIds, IReadOnlyCollection<Guid> categoryIds, Guid? categoryId = null, Guid? brandId = null)
    {
        AddCriteria(StoreProductCriteria.Available(brandIds, categoryIds));
        if (categoryId is { } category)
        {
            AddCriteria(p => p.CategoryId == category);
        }

        if (brandId is { } brand)
        {
            AddCriteria(p => p.BrandId == brand);
        }

        ApplySelector(p => new StorePlacementRow(p.CategoryId, p.BrandId, p.Group, p.Finishes));
        ApplyIgnoreQueryFilters();
        ApplyNoTracking();
    }
}

/// <summary>E-catalogues of open brands, optionally by category, brand or name.</summary>
internal sealed class StoreCataloguesSpec : Specification<ECatalogue>
{
    public StoreCataloguesSpec(IReadOnlyCollection<Guid> brandIds, Guid? categoryId = null, Guid? brandId = null, string? search = null, IReadOnlyCollection<Guid>? ids = null)
    {
        AddCriteria(c => !c.IsDeleted && brandIds.Contains(c.BrandId));
        if (categoryId is { } category)
        {
            AddCriteria(c => c.CategoryId == category);
        }

        if (brandId is { } brand)
        {
            AddCriteria(c => c.BrandId == brand);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            AddCriteria(c => c.Name.Contains(term));
        }

        if (ids is not null)
        {
            AddCriteria(c => ids.Contains(c.Id));
        }

        AddOrderBy(c => c.Name);
        AddOrderBy(c => c.Id);
        ApplyIgnoreQueryFilters();
        ApplyNoTracking();
    }
}

internal static class StoreProductProjection
{
    public static readonly System.Linq.Expressions.Expression<Func<Product, StoreProductRow>> Row = p => new StoreProductRow(
        p.Id, p.TenantId, p.CategoryId, p.BrandId, p.CatalogueId, p.Name, p.DesignCode, p.Group, p.Description, p.Dimensions,
        p.Finishes, p.Quantity,
        p.Discount == null ? null : (DiscountType?)p.Discount.Type,
        p.Discount == null ? null : (decimal?)p.Discount.Value,
        p.ImageKey, p.ThumbnailKey);
}
