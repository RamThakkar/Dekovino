using Dekovino.BuildingBlocks.Abstractions.Errors;
using Dekovino.BuildingBlocks.Abstractions.Persistence;
using Dekovino.Catalogue.Domain;
using Dekovino.Catalogue.Domain.Categories;

namespace Dekovino.Catalogue.Application.Categories;

/// <summary>Product categories: list, add, rename, reorder and deactivate.</summary>
public sealed class CategoryService
{
    private readonly IRepository<Category> _categories;
    private readonly ICatalogueUnitOfWork _unitOfWork;

    public CategoryService(IRepository<Category> categories, ICatalogueUnitOfWork unitOfWork)
    {
        _categories = categories;
        _unitOfWork = unitOfWork;
    }

    public Task<IReadOnlyList<CategoryDto>> ListAsync(bool includeInactive, CancellationToken cancellationToken = default) =>
        _categories.ListAsync(new CategoriesSpec(includeInactive), cancellationToken);

    public async Task<CategoryDto> CreateAsync(CreateCategoryRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var category = Category.Create(request.Slug, request.Name, request.SortOrder);
        await EnsureUniqueAsync(category.Slug, category.Name, null, cancellationToken).ConfigureAwait(false);

        await _categories.AddAsync(category, cancellationToken).ConfigureAwait(false);
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        return ToDto(category);
    }

    public async Task<CategoryDto> UpdateAsync(Guid id, UpdateCategoryRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var category = await _categories.GetByIdAsync(id, cancellationToken).ConfigureAwait(false)
            ?? throw new NotFoundException($"Category {id} was not found.", CatalogueErrors.CategoryNotFound);
        await EnsureUniqueAsync(null, request.Name, id, cancellationToken).ConfigureAwait(false);

        category.Update(request.Name, request.SortOrder, request.IsActive);
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        return ToDto(category);
    }

    private async Task EnsureUniqueAsync(string? slug, string name, Guid? exceptId, CancellationToken cancellationToken)
    {
        if (await _categories.AnyAsync(new CategoryClashSpec(slug, name, exceptId), cancellationToken).ConfigureAwait(false))
        {
            throw new ConflictException($"A category named '{name.Trim()}' or with that id already exists.", CatalogueErrors.CategoryTaken);
        }
    }

    private static CategoryDto ToDto(Category c) => new(c.Id, c.Slug, c.Name, c.SortOrder, c.IsActive);
}
