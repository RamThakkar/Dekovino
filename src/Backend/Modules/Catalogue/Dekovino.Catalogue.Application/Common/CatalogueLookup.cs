using Dekovino.BuildingBlocks.Abstractions.Entities;
using Dekovino.BuildingBlocks.Abstractions.Errors;
using Dekovino.BuildingBlocks.Abstractions.Persistence;
using Dekovino.BuildingBlocks.Abstractions.Specifications;
using Dekovino.Catalogue.Application.Brands;
using Dekovino.Catalogue.Application.Categories;
using Dekovino.Catalogue.Contracts;
using Dekovino.Catalogue.Domain;
using Dekovino.Catalogue.Domain.Brands;
using Dekovino.Catalogue.Domain.Categories;
using Dekovino.Catalogue.Domain.ECatalogues;
using Dekovino.Catalogue.Domain.Products;
using Dekovino.Partners.Contracts;
using FluentValidation;
using FluentValidation.Results;

namespace Dekovino.Catalogue.Application.Common;

/// <summary>
/// Name lookups and placement checks shared by the brand, product and
/// e-catalogue use cases, so each rule ("the brand covers the category", "the
/// catalogue matches client, category and brand") is written once.
/// </summary>
public sealed class CatalogueLookup
{
    private readonly IReadRepository<Category> _categories;
    private readonly IReadRepository<Brand> _brands;
    private readonly IReadRepository<ECatalogue> _catalogues;
    private readonly IReadRepository<Product> _products;
    private readonly IClientDirectory _clients;

    public CatalogueLookup(
        IReadRepository<Category> categories,
        IReadRepository<Brand> brands,
        IReadRepository<ECatalogue> catalogues,
        IReadRepository<Product> products,
        IClientDirectory clients)
    {
        _categories = categories;
        _brands = brands;
        _catalogues = catalogues;
        _products = products;
        _clients = clients;
    }

    public async Task EnsureClientAsync(Guid clientId, CancellationToken cancellationToken)
    {
        if (await _clients.FindAsync(clientId, cancellationToken).ConfigureAwait(false) is null)
        {
            throw new NotFoundException($"Client {clientId} was not found.", CatalogueErrors.ClientNotFound);
        }
    }

    public async Task<Dictionary<Guid, CategoryDto>> CategoriesAsync(IEnumerable<Guid> ids, CancellationToken cancellationToken)
    {
        var distinct = ids.Distinct().ToList();
        return distinct.Count == 0
            ? []
            : (await _categories.ListAsync(new CategoriesSpec(includeInactive: true, distinct), cancellationToken).ConfigureAwait(false))
                .ToDictionary(c => c.Id);
    }

    public async Task<Dictionary<Guid, BrandRef>> BrandsAsync(Guid clientId, IEnumerable<Guid> ids, CancellationToken cancellationToken)
    {
        var distinct = ids.Distinct().ToList();
        return distinct.Count == 0
            ? []
            : (await _brands.ListAsync(new BrandRefsSpec(clientId, distinct, null), cancellationToken).ConfigureAwait(false))
                .ToDictionary(b => b.Id);
    }

    public async Task<Dictionary<Guid, CatalogueRef>> CataloguesAsync(IEnumerable<Guid> ids, CancellationToken cancellationToken)
    {
        var distinct = ids.Distinct().ToList();
        return distinct.Count == 0
            ? []
            : (await _catalogues.ListAsync(new CatalogueRefsSpec(distinct), cancellationToken).ConfigureAwait(false))
                .ToDictionary(c => c.Id);
    }

    /// <summary>Number of (non-removed) products in each of the given e-catalogues.</summary>
    public async Task<Dictionary<Guid, int>> ProductCountsAsync(IReadOnlyCollection<Guid> catalogueIds, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(catalogueIds);
        if (catalogueIds.Count == 0)
        {
            return [];
        }

        var memberships = await _products.ListAsync(new ProductCatalogueIdsSpec(catalogueIds), cancellationToken).ConfigureAwait(false);
        return memberships.GroupBy(id => id).ToDictionary(g => g.Key, g => g.Count());
    }

    /// <summary>Number of (non-removed) products of each of the given brands.</summary>
    public async Task<Dictionary<Guid, int>> BrandProductCountsAsync(IReadOnlyCollection<Guid> brandIds, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(brandIds);
        if (brandIds.Count == 0)
        {
            return [];
        }

        var memberships = await _products.ListAsync(new ProductBrandIdsSpec(brandIds), cancellationToken).ConfigureAwait(false);
        return memberships.GroupBy(id => id).ToDictionary(g => g.Key, g => g.Count());
    }

    /// <summary>
    /// Checks a placement (see <see cref="ICataloguePlacements.CheckAsync"/>) and throws a
    /// validation error listing every broken rule.
    /// </summary>
    public async Task EnsurePlacementAsync(Guid clientId, Guid categoryId, Guid brandId, Guid? catalogueId, CancellationToken cancellationToken)
    {
        var problems = await PlacementProblemsAsync(new CataloguePlacement(clientId, categoryId, brandId, null, catalogueId), cancellationToken)
            .ConfigureAwait(false);
        if (problems.Count > 0)
        {
            throw new ValidationException(problems.Select(p => Failure(p.Field, p.Message, p.ErrorCode)));
        }
    }

    public async Task<IReadOnlyList<PlacementProblem>> PlacementProblemsAsync(CataloguePlacement placement, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(placement);
        var (clientId, categoryId, brandId, productId, catalogueId) = placement;
        var problems = new List<PlacementProblem>();

        var category = await _categories.GetByIdAsync(categoryId, cancellationToken).ConfigureAwait(false);
        if (category is not { IsActive: true })
        {
            problems.Add(new("CategoryId", "The category does not exist or is inactive.", CatalogueErrors.UnknownCategory));
        }

        var brand = await _brands.FirstOrDefaultAsync(new BrandOfClientSpec(clientId, brandId), cancellationToken).ConfigureAwait(false);
        if (brand is null)
        {
            problems.Add(new("BrandId", "The brand does not exist for this client.", CatalogueErrors.BrandNotFound));
        }
        else if (brand.Categories.All(c => c.CategoryId != categoryId))
        {
            problems.Add(new("BrandId", "This brand is not in the chosen category.", CatalogueErrors.BrandNotInCategory));
        }

        if (productId is { } pid)
        {
            var product = await _products.GetByIdAsync(pid, cancellationToken).ConfigureAwait(false);
            if (product is null || product.ClientId != clientId || product.CategoryId != categoryId || product.BrandId != brandId)
            {
                problems.Add(new("ProductId", "The product must belong to the same client, category and brand.", CatalogueErrors.ProductMismatch));
            }
        }

        if (catalogueId is { } cid)
        {
            var catalogue = await _catalogues.GetByIdAsync(cid, cancellationToken).ConfigureAwait(false);
            if (catalogue is null || catalogue.ClientId != clientId || catalogue.CategoryId != categoryId || catalogue.BrandId != brandId)
            {
                problems.Add(new("CatalogueId", "The e-catalogue must belong to the same client, category and brand.", CatalogueErrors.CatalogueMismatch));
            }
        }

        return problems;
    }

    public async Task<ProductRef?> FindProductAsync(Guid productId, CancellationToken cancellationToken)
    {
        var product = await _products.GetByIdAsync(productId, cancellationToken).ConfigureAwait(false);
        if (product is null)
        {
            return null;
        }

        var brand = await _brands.GetByIdAsync(product.BrandId, cancellationToken).ConfigureAwait(false);
        return new ProductRef(product.Id, product.ClientId, product.Code, product.Name, product.DesignCode, product.BrandId, brand?.Name);
    }

    /// <summary>Names of any categories, brands, products and e-catalogues among the ids (all clients).</summary>
    public async Task<IReadOnlyDictionary<Guid, string>> NamesAsync(IReadOnlyCollection<Guid> ids, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(ids);
        var names = new Dictionary<Guid, string>();
        if (ids.Count == 0)
        {
            return names;
        }

        foreach (var c in await _categories.ListAsync(new CategoriesSpec(includeInactive: true, ids), cancellationToken).ConfigureAwait(false))
        {
            names[c.Id] = c.Name;
        }

        foreach (var (id, name) in await _brands.ListAsync(new NamesSpec<Brand>(ids, b => b.Name), cancellationToken).ConfigureAwait(false))
        {
            names[id] = name;
        }

        foreach (var (id, name) in await _products.ListAsync(new NamesSpec<Product>(ids, p => p.Name), cancellationToken).ConfigureAwait(false))
        {
            names[id] = name;
        }

        foreach (var (id, name) in await _catalogues.ListAsync(new NamesSpec<ECatalogue>(ids, c => c.Name), cancellationToken).ConfigureAwait(false))
        {
            names[id] = name;
        }

        return names;
    }

    private static ValidationFailure Failure(string field, string message, string code) =>
        new(field, message) { ErrorCode = code };
}

/// <summary>(Id, display name) of the entities with the given ids.</summary>
internal sealed class NamesSpec<T> : Specification<T, IdName>
    where T : Entity
{
    public NamesSpec(IReadOnlyCollection<Guid> ids, System.Linq.Expressions.Expression<Func<T, string>> name)
    {
        AddCriteria(e => ids.Contains(e.Id));
        var parameter = name.Parameters[0];
        var body = System.Linq.Expressions.Expression.New(
            typeof(IdName).GetConstructor([typeof(Guid), typeof(string)])!,
            System.Linq.Expressions.Expression.Property(parameter, nameof(Entity.Id)),
            name.Body);
        ApplySelector(System.Linq.Expressions.Expression.Lambda<Func<T, IdName>>(body, parameter));
        ApplyNoTracking();
    }
}

internal sealed record IdName(Guid Id, string Name);

internal sealed class BrandOfClientSpec : Specification<Brand>
{
    public BrandOfClientSpec(Guid clientId, Guid brandId)
    {
        AddCriteria(b => b.Id == brandId && b.TenantId == clientId);
        ApplyNoTracking();
    }
}

internal sealed class CatalogueRefsSpec : Specification<ECatalogue, CatalogueRef>
{
    public CatalogueRefsSpec(IReadOnlyCollection<Guid> ids)
    {
        AddCriteria(c => ids.Contains(c.Id));
        ApplySelector(c => new CatalogueRef(c.Id, c.Code, c.Name));
        ApplyNoTracking();
    }
}

internal sealed class ProductBrandIdsSpec : Specification<Product, Guid>
{
    public ProductBrandIdsSpec(IReadOnlyCollection<Guid> brandIds)
    {
        AddCriteria(p => brandIds.Contains(p.BrandId));
        ApplySelector(p => p.BrandId);
        ApplyNoTracking();
    }
}

internal sealed class ProductCatalogueIdsSpec : Specification<Product, Guid>
{
    public ProductCatalogueIdsSpec(IReadOnlyCollection<Guid> catalogueIds)
    {
        AddCriteria(p => p.CatalogueId != null && catalogueIds.Contains(p.CatalogueId.Value));
        ApplySelector(p => p.CatalogueId!.Value);
        ApplyNoTracking();
    }
}
