using Dekovino.BuildingBlocks.Abstractions.Errors;
using Dekovino.BuildingBlocks.Abstractions.Paging;
using Dekovino.BuildingBlocks.Abstractions.Persistence;
using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Abstractions.Storage;
using Dekovino.BuildingBlocks.Abstractions.Values;
using Dekovino.Catalogue.Application.Categories;
using Dekovino.Catalogue.Application.Common;
using Dekovino.Catalogue.Contracts;
using Dekovino.Catalogue.Domain;
using Dekovino.Catalogue.Domain.Products;
using Microsoft.Extensions.Options;

namespace Dekovino.Catalogue.Application.Products;

/// <summary>
/// The Products screen: a client's products by category and brand (gallery and
/// table with search, status and group filters, sorting, paging), create, edit and
/// remove (soft). Images use the S3 upload flow (purpose <c>product-image</c>).
/// </summary>
public sealed class ProductService
{
    private readonly IRepository<Product> _products;
    private readonly ICatalogueUnitOfWork _unitOfWork;
    private readonly CatalogueLookup _lookup;
    private readonly IFileStorageService _files;
    private readonly ICodeGenerator _codes;
    private readonly ICurrentUser _currentUser;
    private readonly CatalogueOptions _options;

    public ProductService(
        IRepository<Product> products,
        ICatalogueUnitOfWork unitOfWork,
        CatalogueLookup lookup,
        IFileStorageService files,
        ICodeGenerator codes,
        ICurrentUser currentUser,
        IOptions<CatalogueOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        _products = products;
        _unitOfWork = unitOfWork;
        _lookup = lookup;
        _files = files;
        _codes = codes;
        _currentUser = currentUser;
        _options = options.Value;
    }

    public async Task<PagedResult<ProductDto>> SearchAsync(SearchProductsQuery query, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(query);
        await _lookup.EnsureClientAsync(query.ClientId, cancellationToken).ConfigureAwait(false);

        var page = await _products.PageAsync(new SearchProductsSpec(query), query.PageNumber, query.PageSize, cancellationToken)
            .ConfigureAwait(false);
        var items = await ToDtosAsync(query.ClientId, page.Items, cancellationToken).ConfigureAwait(false);
        return new PagedResult<ProductDto>(items, page.TotalCount, page.PageNumber, page.PageSize);
    }

    public async Task<IReadOnlyList<string>> GroupsAsync(Guid clientId, CancellationToken cancellationToken = default)
    {
        await _lookup.EnsureClientAsync(clientId, cancellationToken).ConfigureAwait(false);
        var groups = await _products.ListAsync(new ProductGroupsSpec(clientId), cancellationToken).ConfigureAwait(false);
        return groups.Distinct(StringComparer.OrdinalIgnoreCase).Order(StringComparer.OrdinalIgnoreCase).ToList();
    }

    public async Task<ProductDto> GetAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var p = await LoadAsync(id, cancellationToken).ConfigureAwait(false);
        var row = new ProductRow(
            p.Id, p.Code, p.ClientId, p.CategoryId, p.BrandId, p.CatalogueId, p.Name, p.DesignCode, p.Group,
            p.Description, p.Dimensions, p.Finishes, p.Quantity, p.Discount?.Type, p.Discount?.Value,
            p.Status, p.ImageKey, p.ThumbnailKey, p.FullSheetKey, p.ModifiedAtUtc ?? p.CreatedAtUtc);
        return (await ToDtosAsync(p.ClientId, [row], cancellationToken).ConfigureAwait(false))[0];
    }

    public async Task<ProductDto> CreateAsync(Guid clientId, SaveProductRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        if (string.IsNullOrWhiteSpace(request.ImageUploadKey))
        {
            throw new BadRequestException("Upload the product image first.", CatalogueErrors.Required);
        }

        await _lookup.EnsureClientAsync(clientId, cancellationToken).ConfigureAwait(false);
        await _lookup.EnsurePlacementAsync(clientId, request.CategoryId, request.BrandId, request.CatalogueId, cancellationToken).ConfigureAwait(false);
        var code = await _codes.NextAsync(CatalogueCodeKinds.Product, cancellationToken).ConfigureAwait(false);
        // The design code is generated (the product ID) when the form leaves it blank.
        if (string.IsNullOrWhiteSpace(request.DesignCode))
        {
            request = request with { DesignCode = code };
        }

        await EnsureDesignCodeFreeAsync(clientId, request.DesignCode, null, cancellationToken).ConfigureAwait(false);

        var image = await CommitAsync(request.ImageUploadKey, cancellationToken).ConfigureAwait(false);
        var thumbnail = await CommitAsync(request.ThumbnailUploadKey, cancellationToken).ConfigureAwait(false);
        var fullSheet = await CommitAsync(request.FullSheetUploadKey, cancellationToken).ConfigureAwait(false);

        var product = Product.Create(
            code, clientId, Placement(request), Details(request), _options.DefaultProductGroup, _options.MaxFinishesPerProduct,
            image!, thumbnail, fullSheet);

        await _products.AddAsync(product, cancellationToken).ConfigureAwait(false);
        await SaveOrDeleteFilesAsync([image, thumbnail, fullSheet], cancellationToken).ConfigureAwait(false);
        return await GetAsync(product.Id, cancellationToken).ConfigureAwait(false);
    }

    public async Task<ProductDto> UpdateAsync(Guid id, SaveProductRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var product = await LoadAsync(id, cancellationToken).ConfigureAwait(false);
        await _lookup.EnsurePlacementAsync(product.ClientId, request.CategoryId, request.BrandId, request.CatalogueId, cancellationToken).ConfigureAwait(false);
        if (string.IsNullOrWhiteSpace(request.DesignCode))
        {
            request = request with { DesignCode = product.DesignCode };
        }

        await EnsureDesignCodeFreeAsync(product.ClientId, request.DesignCode, id, cancellationToken).ConfigureAwait(false);

        var image = await CommitAsync(request.ImageUploadKey, cancellationToken).ConfigureAwait(false);
        var thumbnail = await CommitAsync(request.ThumbnailUploadKey, cancellationToken).ConfigureAwait(false);
        var fullSheet = await CommitAsync(request.FullSheetUploadKey, cancellationToken).ConfigureAwait(false);

        product.Place(Placement(request));
        product.Update(Details(request), _options.DefaultProductGroup, _options.MaxFinishesPerProduct);
        var replaced = product.ReplaceImages(image ?? product.ImageKey, thumbnail ?? product.ThumbnailKey, fullSheet ?? product.FullSheetKey);

        await SaveOrDeleteFilesAsync([image, thumbnail, fullSheet], cancellationToken).ConfigureAwait(false);
        foreach (var key in replaced)
        {
            await _files.DeleteAsync(key, CancellationToken.None).ConfigureAwait(false);
        }

        return await GetAsync(id, cancellationToken).ConfigureAwait(false);
    }

    /// <summary>Soft delete ("Removed"): hidden everywhere, kept for audit. Images stay for the record.</summary>
    public async Task RemoveAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var product = await LoadAsync(id, cancellationToken).ConfigureAwait(false);
        _products.Remove(product);
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
    }

    private async Task<List<ProductDto>> ToDtosAsync(Guid clientId, IReadOnlyList<ProductRow> rows, CancellationToken cancellationToken)
    {
        var categories = await _lookup.CategoriesAsync(rows.Select(r => r.CategoryId), cancellationToken).ConfigureAwait(false);
        var brands = await _lookup.BrandsAsync(clientId, rows.Select(r => r.BrandId), cancellationToken).ConfigureAwait(false);
        var catalogues = await _lookup.CataloguesAsync(rows.Where(r => r.CatalogueId is not null).Select(r => r.CatalogueId!.Value), cancellationToken)
            .ConfigureAwait(false);

        var result = new List<ProductDto>(rows.Count);
        foreach (var r in rows)
        {
            result.Add(new ProductDto(
                r.Id, r.Code, r.ClientId,
                categories.GetValueOrDefault(r.CategoryId),
                brands.GetValueOrDefault(r.BrandId),
                r.CatalogueId is { } c ? catalogues.GetValueOrDefault(c) : null,
                r.Name, r.DesignCode, r.Group, r.Description, r.Dimensions, r.Finishes, r.Quantity,
                r.DiscountType, r.DiscountValue, r.Status,
                await _files.GetDownloadUrlAsync(r.ImageKey).ConfigureAwait(false),
                r.ThumbnailKey is null ? null : await _files.GetDownloadUrlAsync(r.ThumbnailKey).ConfigureAwait(false),
                r.FullSheetKey is null ? null : await _files.GetDownloadUrlAsync(r.FullSheetKey).ConfigureAwait(false),
                r.UpdatedAtUtc));
        }

        return result;
    }

    private static ProductPlacement Placement(SaveProductRequest r) => new(r.CategoryId, r.BrandId, r.CatalogueId);

    private static ProductDetails Details(SaveProductRequest r) => new(
        r.Name, r.DesignCode, r.Group, r.Description, r.Dimensions, r.Finishes ?? [], r.Quantity,
        r is { DiscountType: { } type, DiscountValue: { } value } ? Discount.Create(type, value) : null,
        r.Status);

    private async Task<string?> CommitAsync(string? uploadKey, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(uploadKey))
        {
            return null;
        }

        var owner = _currentUser.UserId ?? throw new InvalidOperationException("Uploads require a signed-in user.");
        return (await _files.CommitUploadAsync(_options.ProductImagePurpose, uploadKey, owner, cancellationToken).ConfigureAwait(false)).Key;
    }

    private async Task SaveOrDeleteFilesAsync(IEnumerable<string?> newFiles, CancellationToken cancellationToken)
    {
        try
        {
            await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        }
        catch
        {
            foreach (var key in newFiles.OfType<string>())
            {
                await _files.DeleteAsync(key, CancellationToken.None).ConfigureAwait(false);
            }

            throw;
        }
    }

    private async Task EnsureDesignCodeFreeAsync(Guid clientId, string designCode, Guid? exceptId, CancellationToken cancellationToken)
    {
        if (await _products.AnyAsync(new DesignCodeTakenSpec(clientId, designCode, exceptId), cancellationToken).ConfigureAwait(false))
        {
            throw new ConflictException($"Design code '{designCode.Trim()}' is already used by another product of this client.",
                CatalogueErrors.DesignCodeTaken);
        }
    }

    private async Task<Product> LoadAsync(Guid id, CancellationToken cancellationToken) =>
        await _products.GetByIdAsync(id, cancellationToken).ConfigureAwait(false)
        ?? throw new NotFoundException($"Product {id} was not found.", CatalogueErrors.ProductNotFound);
}
