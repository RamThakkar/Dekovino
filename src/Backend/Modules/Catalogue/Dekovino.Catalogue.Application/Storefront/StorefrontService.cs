using Dekovino.BuildingBlocks.Abstractions.Errors;
using Dekovino.BuildingBlocks.Abstractions.Paging;
using Dekovino.BuildingBlocks.Abstractions.Persistence;
using Dekovino.BuildingBlocks.Abstractions.Storage;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.Catalogue.Application.Categories;
using Dekovino.Catalogue.Application.Products;
using Dekovino.Catalogue.Contracts;
using Dekovino.Catalogue.Domain;
using Dekovino.Catalogue.Domain.Brands;
using Dekovino.Catalogue.Domain.Categories;
using Dekovino.Catalogue.Domain.ECatalogues;
using Dekovino.Catalogue.Domain.Products;
using Dekovino.Partners.Contracts;
using Microsoft.Extensions.Options;

namespace Dekovino.Catalogue.Application.Storefront;

/// <summary>
/// The customer storefront (guests too): categories → brands → e-catalogues → designs with
/// their textures/finishes, search, filters and sorting, and the product page. One rule decides
/// what is visible: published products of brands that are active and within their access period,
/// of clients that are active, in active categories.
/// </summary>
public sealed class StorefrontService : IStoreCatalogue
{
    private readonly IReadRepository<Category> _categories;
    private readonly IReadRepository<Brand> _brands;
    private readonly IReadRepository<ECatalogue> _catalogues;
    private readonly IReadRepository<Product> _products;
    private readonly IClientDirectory _clients;
    private readonly IBusinessCalendar _calendar;
    private readonly IFileStorageService _files;
    private readonly CatalogueOptions _options;

    public StorefrontService(
        IReadRepository<Category> categories,
        IReadRepository<Brand> brands,
        IReadRepository<ECatalogue> catalogues,
        IReadRepository<Product> products,
        IClientDirectory clients,
        IBusinessCalendar calendar,
        IFileStorageService files,
        IOptions<CatalogueOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        _categories = categories;
        _brands = brands;
        _catalogues = catalogues;
        _products = products;
        _clients = clients;
        _calendar = calendar;
        _files = files;
        _options = options.Value;
    }

    public async Task<IReadOnlyList<StoreCategoryDto>> CategoriesAsync(CancellationToken cancellationToken = default)
    {
        var scope = await ScopeAsync(cancellationToken).ConfigureAwait(false);
        var placements = await PlacementsAsync(scope, null, null, cancellationToken).ConfigureAwait(false);
        var catalogues = await _catalogues.ListAsync(new StoreCataloguesSpec(scope.BrandIds), cancellationToken).ConfigureAwait(false);
        var pictures = (await _categories.ListAsync(new CategoryThumbnailsSpec(scope.Categories.Select(c => c.Id).ToList()), cancellationToken).ConfigureAwait(false))
            .Where(k => k.ThumbnailKey is not null)
            .ToDictionary(k => k.Id, k => k.ThumbnailKey!);
        var result = new List<StoreCategoryDto>(scope.Categories.Count);
        foreach (var c in scope.Categories)
        {
            // A brand counts under a category only when something can be browsed there (a published product or an e-catalogue).
            result.Add(new StoreCategoryDto(
                c.Id, c.Slug, c.Name,
                scope.Brands.Count(b => b.CategoryIds.Contains(c.Id)
                    && (placements.Any(p => p.CategoryId == c.Id && p.BrandId == b.Id) || catalogues.Any(k => k.CategoryId == c.Id && k.BrandId == b.Id))),
                placements.Count(p => p.CategoryId == c.Id),
                pictures.TryGetValue(c.Id, out var key) ? await _files.GetDownloadUrlAsync(key).ConfigureAwait(false) : null));
        }

        return result;
    }

    public async Task<IReadOnlyList<StoreBrandDto>> BrandsAsync(
        Guid? categoryId, string? search, StoreBrandSort sort, CancellationToken cancellationToken = default)
    {
        var scope = await ScopeAsync(cancellationToken).ConfigureAwait(false);
        var brands = scope.Brands.AsEnumerable();
        if (categoryId is { } category)
        {
            brands = brands.Where(b => b.CategoryIds.Contains(category));
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            brands = brands.Where(b => b.Name.Contains(term, StringComparison.OrdinalIgnoreCase));
        }

        var list = brands.ToList();
        var placements = await PlacementsAsync(scope, categoryId, null, cancellationToken).ConfigureAwait(false);
        var catalogues = await _catalogues.ListAsync(new StoreCataloguesSpec(scope.BrandIds, categoryId), cancellationToken).ConfigureAwait(false);

        var result = new List<StoreBrandDto>(list.Count);
        foreach (var b in list)
        {
            // Under a category, list only brands with something to browse there (no empty "No products yet" pages).
            if (categoryId is not null && !placements.Any(p => p.BrandId == b.Id) && !catalogues.Any(c => c.BrandId == b.Id))
            {
                continue;
            }

            result.Add(new StoreBrandDto(
                b.Id, b.Name, b.CategoryIds,
                b.ThumbnailKey is null ? null : await _files.GetDownloadUrlAsync(b.ThumbnailKey).ConfigureAwait(false),
                placements.Count(p => p.BrandId == b.Id),
                catalogues.Count(c => c.BrandId == b.Id)));
        }

        return sort == StoreBrandSort.Name
            ? result.OrderBy(b => b.Name, StringComparer.OrdinalIgnoreCase).ToList()
            : result.OrderByDescending(b => b.CatalogueCount > 0).ThenBy(b => b.Name, StringComparer.OrdinalIgnoreCase).ToList();
    }

    public async Task<IReadOnlyList<StoreCatalogueDto>> CataloguesAsync(
        Guid? categoryId, Guid? brandId, string? search, CancellationToken cancellationToken = default)
    {
        var scope = await ScopeAsync(cancellationToken).ConfigureAwait(false);
        var catalogues = await _catalogues.ListAsync(new StoreCataloguesSpec(scope.BrandIds, categoryId, brandId, search), cancellationToken)
            .ConfigureAwait(false);
        return await ToCatalogueDtosAsync(scope, catalogues).ConfigureAwait(false);
    }

    public async Task<PagedResult<StoreProductDto>> ProductsAsync(StoreProductsQuery query, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(query);
        var scope = await ScopeAsync(cancellationToken).ConfigureAwait(false);
        var page = await _products.PageAsync(
            new StoreProductsSpec(query, scope.BrandIds, scope.CategoryIds), query.PageNumber, query.PageSize, cancellationToken).ConfigureAwait(false);
        return new PagedResult<StoreProductDto>(
            await ToDtosAsync(scope, page.Items).ConfigureAwait(false), page.TotalCount, page.PageNumber, page.PageSize);
    }

    public async Task<StoreFiltersDto> FiltersAsync(Guid? categoryId, Guid? brandId, CancellationToken cancellationToken = default)
    {
        var scope = await ScopeAsync(cancellationToken).ConfigureAwait(false);
        var placements = await PlacementsAsync(scope, categoryId, brandId, cancellationToken).ConfigureAwait(false);
        return new StoreFiltersDto(
            placements.Select(p => p.Group).Distinct(StringComparer.OrdinalIgnoreCase).Order(StringComparer.OrdinalIgnoreCase).ToList(),
            placements.SelectMany(p => p.Finishes).Distinct(StringComparer.OrdinalIgnoreCase).Order(StringComparer.OrdinalIgnoreCase).ToList());
    }

    public async Task<StoreProductDetailDto> ProductAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var scope = await ScopeAsync(cancellationToken).ConfigureAwait(false);
        var row = (await _products.ListAsync(new StoreProductsByIdSpec([id], scope.BrandIds, scope.CategoryIds), cancellationToken).ConfigureAwait(false))
            .FirstOrDefault()
            ?? throw new NotFoundException($"Product {id} is not available.", CatalogueErrors.ProductNotFound);

        var related = _options.StoreRelatedProducts == 0
            ? []
            : await _products.ListAsync(
                new RelatedProductsSpec(row.BrandId, row.Id, _options.StoreRelatedProducts, scope.BrandIds, scope.CategoryIds), cancellationToken)
                .ConfigureAwait(false);

        StoreCatalogueDto? catalogue = null;
        if (row.CatalogueId is { } catalogueId)
        {
            var found = await _catalogues.ListAsync(new StoreCataloguesSpec(scope.BrandIds, ids: [catalogueId]), cancellationToken).ConfigureAwait(false);
            catalogue = (await ToCatalogueDtosAsync(scope, found).ConfigureAwait(false)).FirstOrDefault();
        }

        var cards = await ToDtosAsync(scope, [row, .. related]).ConfigureAwait(false);
        return new StoreProductDetailDto(cards[0], row.Description, catalogue, cards.Skip(1).ToList());
    }

    /// <inheritdoc />
    public async Task<IReadOnlyList<StoreProductRef>> FindProductsAsync(IReadOnlyCollection<Guid> productIds, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(productIds);
        if (productIds.Count == 0)
        {
            return [];
        }

        var scope = await ScopeAsync(cancellationToken).ConfigureAwait(false);
        var available = (await _products.ListAsync(new StoreProductsByIdSpec(productIds, scope.BrandIds, scope.CategoryIds), cancellationToken)
            .ConfigureAwait(false)).Select(r => r.Id).ToHashSet();
        var rows = await _products.ListAsync(new AnyProductsByIdSpec(productIds), cancellationToken).ConfigureAwait(false);

        // Brand names of products no longer on sale come from their (now closed) brand.
        var missing = rows.Select(r => r.BrandId).Where(b => !scope.BrandNames.ContainsKey(b)).Distinct().ToList();
        var names = new Dictionary<Guid, string>(scope.BrandNames);
        if (missing.Count > 0)
        {
            foreach (var b in await _brands.ListAsync(new BrandNamesSpec(missing), cancellationToken).ConfigureAwait(false))
            {
                names[b.Id] = b.Name;
            }
        }

        var result = new List<StoreProductRef>(rows.Count);
        foreach (var r in rows)
        {
            result.Add(new StoreProductRef(
                r.Id, r.ClientId, r.Name, r.DesignCode, r.CategoryId, r.BrandId, names.GetValueOrDefault(r.BrandId, string.Empty), r.Finishes,
                await _files.GetDownloadUrlAsync(r.ImageKey).ConfigureAwait(false),
                available.Contains(r.Id)));
        }

        return result;
    }

    /// <summary>What is open today: categories, brands (with names) and their ids for the product filters.</summary>
    private async Task<StoreScope> ScopeAsync(CancellationToken cancellationToken)
    {
        var today = _calendar.Today;
        var categories = await _categories.ListAsync(new CategoriesSpec(includeInactive: false), cancellationToken).ConfigureAwait(false);
        var clients = await _clients.ActiveIdsAsync(today, cancellationToken).ConfigureAwait(false);
        var brands = clients.Count == 0
            ? []
            : await _brands.ListAsync(new OpenBrandsSpec(clients, today), cancellationToken).ConfigureAwait(false);
        return new StoreScope(categories, brands);
    }

    private Task<IReadOnlyList<StorePlacementRow>> PlacementsAsync(StoreScope scope, Guid? categoryId, Guid? brandId, CancellationToken cancellationToken) =>
        _products.ListAsync(new StorePlacementsSpec(scope.BrandIds, scope.CategoryIds, categoryId, brandId), cancellationToken);

    private async Task<List<StoreProductDto>> ToDtosAsync(StoreScope scope, IReadOnlyList<ProductRow> rows)
    {
        var result = new List<StoreProductDto>(rows.Count);
        foreach (var r in rows)
        {
            var image = await _files.GetDownloadUrlAsync(r.ImageKey).ConfigureAwait(false);
            result.Add(new StoreProductDto(
                r.Id, r.Name, r.DesignCode, r.Group,
                new StoreNamedRef(r.CategoryId, scope.CategoryNames.GetValueOrDefault(r.CategoryId, string.Empty)),
                new StoreNamedRef(r.BrandId, scope.BrandNames.GetValueOrDefault(r.BrandId, string.Empty)),
                r.CatalogueId, r.Dimensions, r.Finishes, r.DiscountType, r.DiscountValue,
                r.Quantity is null or > 0,
                image,
                r.ThumbnailKey is null ? image : await _files.GetDownloadUrlAsync(r.ThumbnailKey).ConfigureAwait(false),
                r.FullSheetKey is null ? null : await _files.GetDownloadUrlAsync(r.FullSheetKey).ConfigureAwait(false)));
        }

        return result;
    }

    private async Task<List<StoreCatalogueDto>> ToCatalogueDtosAsync(StoreScope scope, IReadOnlyList<ECatalogue> catalogues)
    {
        var result = new List<StoreCatalogueDto>(catalogues.Count);
        foreach (var c in catalogues)
        {
            result.Add(new StoreCatalogueDto(
                c.Id, c.Name, c.CategoryId, new StoreNamedRef(c.BrandId, scope.BrandNames.GetValueOrDefault(c.BrandId, string.Empty)), c.SizeBytes,
                await _files.GetDownloadUrlAsync(c.FileKey).ConfigureAwait(false)));
        }

        return result;
    }

    private sealed class StoreScope
    {
        public StoreScope(IReadOnlyList<CategoryDto> categories, IReadOnlyList<StoreBrandRow> brands)
        {
            Categories = categories;
            Brands = brands;
            CategoryIds = categories.Select(c => c.Id).ToList();
            BrandIds = brands.Select(b => b.Id).ToList();
            CategoryNames = categories.ToDictionary(c => c.Id, c => c.Name);
            BrandNames = brands.ToDictionary(b => b.Id, b => b.Name);
        }

        public IReadOnlyList<CategoryDto> Categories { get; }

        public IReadOnlyList<StoreBrandRow> Brands { get; }

        public List<Guid> CategoryIds { get; }

        public List<Guid> BrandIds { get; }

        public Dictionary<Guid, string> CategoryNames { get; }

        public Dictionary<Guid, string> BrandNames { get; }
    }
}
