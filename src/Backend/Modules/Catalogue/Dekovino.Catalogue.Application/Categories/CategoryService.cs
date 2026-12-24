using Dekovino.BuildingBlocks.Abstractions.Errors;
using Dekovino.BuildingBlocks.Abstractions.Persistence;
using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Abstractions.Storage;
using Dekovino.Catalogue.Domain;
using Dekovino.Catalogue.Domain.Brands;
using Dekovino.Catalogue.Domain.Categories;
using Dekovino.Catalogue.Domain.Products;
using Microsoft.Extensions.Options;

namespace Dekovino.Catalogue.Application.Categories;

/// <summary>Product categories: list, add, rename, reorder, deactivate and set the shared picture.</summary>
public sealed class CategoryService
{
    private readonly IRepository<Category> _categories;
    private readonly IRepository<Brand> _brands;
    private readonly IRepository<Product> _products;
    private readonly ICatalogueUnitOfWork _unitOfWork;
    private readonly IFileStorageService _files;
    private readonly ICurrentUser _currentUser;
    private readonly CatalogueOptions _options;

    public CategoryService(
        IRepository<Category> categories, IRepository<Brand> brands, IRepository<Product> products, ICatalogueUnitOfWork unitOfWork, IFileStorageService files, ICurrentUser currentUser, IOptions<CatalogueOptions> options)
    {
        _categories = categories;
        _brands = brands;
        _products = products;
        _unitOfWork = unitOfWork;
        _files = files;
        _currentUser = currentUser;
        _options = options.Value;
    }

    public async Task<IReadOnlyList<CategoryDto>> ListAsync(bool includeInactive, CancellationToken cancellationToken = default)
    {
        var rows = await _categories.ListAsync(new CategoriesSpec(includeInactive), cancellationToken).ConfigureAwait(false);
        return await WithThumbnailsAsync(rows, cancellationToken).ConfigureAwait(false);
    }

    /// <summary>Adds each category's picture link to the rows.</summary>
    public async Task<IReadOnlyList<CategoryDto>> WithThumbnailsAsync(IReadOnlyList<CategoryDto> rows, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(rows);
        if (rows.Count == 0)
        {
            return rows;
        }

        var keys = (await _categories.ListAsync(new CategoryThumbnailsSpec(rows.Select(r => r.Id).ToList()), cancellationToken).ConfigureAwait(false))
            .Where(k => k.ThumbnailKey is not null)
            .ToDictionary(k => k.Id, k => k.ThumbnailKey!);
        var result = new List<CategoryDto>(rows.Count);
        foreach (var row in rows)
        {
            result.Add(keys.TryGetValue(row.Id, out var key)
                ? row with { ThumbnailUrl = await _files.GetDownloadUrlAsync(key).ConfigureAwait(false) }
                : row);
        }

        return result;
    }

    public async Task<CategoryDto> CreateAsync(CreateCategoryRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var category = Category.Create(request.Slug, request.Name, request.SortOrder);
        await EnsureUniqueAsync(category.Slug, category.Name, null, cancellationToken).ConfigureAwait(false);

        var thumbnail = await CommitAsync(request.ThumbnailUploadKey, cancellationToken).ConfigureAwait(false);
        category.ReplaceThumbnail(thumbnail);
        await _categories.AddAsync(category, cancellationToken).ConfigureAwait(false);
        await SaveOrDeleteAsync(thumbnail, cancellationToken).ConfigureAwait(false);
        return await ToDtoAsync(category).ConfigureAwait(false);
    }

    public async Task<CategoryDto> UpdateAsync(Guid id, UpdateCategoryRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var category = await _categories.GetByIdAsync(id, cancellationToken).ConfigureAwait(false)
            ?? throw new NotFoundException($"Category {id} was not found.", CatalogueErrors.CategoryNotFound);
        await EnsureUniqueAsync(null, request.Name, id, cancellationToken).ConfigureAwait(false);

        if (category.IsActive && !request.IsActive)
        {
            // Switching a category off (the Admin's "Delete") is refused while a brand or product still uses it.
            if (await _brands.AnyAsync(new BrandsInCategorySpec(id), cancellationToken).ConfigureAwait(false)
                || await _products.AnyAsync(new ProductsInCategorySpec(id), cancellationToken).ConfigureAwait(false))
            {
                throw new ConflictException($"'{category.Name}' is used by a brand or product, so it can't be removed.", CatalogueErrors.CategoryInUse);
            }
        }

        category.Update(request.Name, request.SortOrder, request.IsActive);
        var thumbnail = await CommitAsync(request.ThumbnailUploadKey, cancellationToken).ConfigureAwait(false);
        string? previous = null;
        if (thumbnail is not null)
        {
            previous = category.ReplaceThumbnail(thumbnail);
        }

        await SaveOrDeleteAsync(thumbnail, cancellationToken).ConfigureAwait(false);
        if (previous is not null)
        {
            await _files.DeleteAsync(previous, CancellationToken.None).ConfigureAwait(false);
        }

        return await ToDtoAsync(category).ConfigureAwait(false);
    }

    private async Task<string?> CommitAsync(string? uploadKey, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(uploadKey))
        {
            return null;
        }

        var owner = _currentUser.UserId ?? throw new InvalidOperationException("Uploads require a signed-in user.");
        return (await _files.CommitUploadAsync(_options.CategoryThumbnailPurpose, uploadKey, owner, cancellationToken).ConfigureAwait(false)).Key;
    }

    private async Task SaveOrDeleteAsync(string? newFile, CancellationToken cancellationToken)
    {
        try
        {
            await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        }
        catch when (newFile is not null)
        {
            await _files.DeleteAsync(newFile, CancellationToken.None).ConfigureAwait(false);
            throw;
        }
    }

    private async Task EnsureUniqueAsync(string? slug, string name, Guid? exceptId, CancellationToken cancellationToken)
    {
        if (await _categories.AnyAsync(new CategoryClashSpec(slug, name, exceptId), cancellationToken).ConfigureAwait(false))
        {
            throw new ConflictException($"A category named '{name.Trim()}' or with that id already exists.", CatalogueErrors.CategoryTaken);
        }
    }

    private async Task<CategoryDto> ToDtoAsync(Category c) =>
        new(c.Id, c.Slug, c.Name, c.SortOrder, c.IsActive, c.ThumbnailKey is null ? null : await _files.GetDownloadUrlAsync(c.ThumbnailKey).ConfigureAwait(false));
}
