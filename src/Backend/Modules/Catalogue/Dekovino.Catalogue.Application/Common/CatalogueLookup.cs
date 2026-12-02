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
        if (catalogueIds.Count == 0)
        {
            return [];
        }

        var memberships = await _products.ListAsync(new ProductCatalogueIdsSpec(catalogueIds), cancellationToken).ConfigureAwait(false);
        return memberships.GroupBy(id => id).ToDictionary(g => g.Key, g => g.Count());
    }

    /// <summary>
    /// Checks a product or e-catalogue placement: an active category, a brand of the
    /// client that covers it, and (when given) an e-catalogue of the same client,
    /// category and brand. Failures are field errors on the request.
    /// </summary>
    public async Task EnsurePlacementAsync(Guid clientId, Guid categoryId, Guid brandId, Guid? catalogueId, CancellationToken cancellationToken)
    {
        var failures = new List<ValidationFailure>();

        var category = await _categories.GetByIdAsync(categoryId, cancellationToken).ConfigureAwait(false);
        if (category is not { IsActive: true })
        {
            failures.Add(Failure("CategoryId", "The category does not exist or is inactive.", CatalogueErrors.UnknownCategory));
        }

        var brand = await _brands.FirstOrDefaultAsync(new BrandOfClientSpec(clientId, brandId), cancellationToken).ConfigureAwait(false);
        if (brand is null)
        {
            failures.Add(Failure("BrandId", "The brand does not exist for this client.", CatalogueErrors.BrandNotFound));
        }
        else if (brand.Categories.All(c => c.CategoryId != categoryId))
        {
            failures.Add(Failure("BrandId", "This brand is not in the chosen category.", CatalogueErrors.BrandNotInCategory));
        }

        if (catalogueId is { } id)
        {
            var catalogue = await _catalogues.GetByIdAsync(id, cancellationToken).ConfigureAwait(false);
            if (catalogue is null || catalogue.ClientId != clientId || catalogue.CategoryId != categoryId || catalogue.BrandId != brandId)
            {
                failures.Add(Failure("CatalogueId", "The e-catalogue must belong to the same client, category and brand.", CatalogueErrors.CatalogueMismatch));
            }
        }

        if (failures.Count > 0)
        {
            throw new ValidationException(failures);
        }
    }

    private static ValidationFailure Failure(string field, string message, string code) =>
        new(field, message) { ErrorCode = code };
}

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

internal sealed class ProductCatalogueIdsSpec : Specification<Product, Guid>
{
    public ProductCatalogueIdsSpec(IReadOnlyCollection<Guid> catalogueIds)
    {
        AddCriteria(p => p.CatalogueId != null && catalogueIds.Contains(p.CatalogueId.Value));
        ApplySelector(p => p.CatalogueId!.Value);
        ApplyNoTracking();
    }
}
