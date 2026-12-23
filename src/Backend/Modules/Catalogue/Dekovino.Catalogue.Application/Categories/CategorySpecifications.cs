using Dekovino.BuildingBlocks.Abstractions.Specifications;
using Dekovino.Catalogue.Domain.Categories;

namespace Dekovino.Catalogue.Application.Categories;

internal sealed class CategoriesSpec : Specification<Category, CategoryDto>
{
    public CategoriesSpec(bool includeInactive, IReadOnlyCollection<Guid>? ids = null)
    {
        if (!includeInactive)
        {
            AddCriteria(c => c.IsActive);
        }

        if (ids is not null)
        {
            AddCriteria(c => ids.Contains(c.Id));
        }

        AddOrderBy(c => c.SortOrder);
        AddOrderBy(c => c.Name);
        ApplySelector(c => new CategoryDto(c.Id, c.Slug, c.Name, c.SortOrder, c.IsActive));
        ApplyNoTracking();
    }
}

/// <summary>A category with its picture's storage key, for the places that turn it into a link.</summary>
internal sealed record CategoryThumbnailRow(Guid Id, string? ThumbnailKey);

internal sealed class CategoryThumbnailsSpec : Specification<Category, CategoryThumbnailRow>
{
    public CategoryThumbnailsSpec(IReadOnlyCollection<Guid>? ids = null)
    {
        if (ids is not null)
        {
            AddCriteria(c => ids.Contains(c.Id));
        }

        ApplySelector(c => new CategoryThumbnailRow(c.Id, c.ThumbnailKey));
        ApplyNoTracking();
    }
}

internal sealed class CategoryClashSpec : Specification<Category>
{
    public CategoryClashSpec(string? slug, string name, Guid? exceptId)
    {
        var trimmed = name.Trim();
        AddCriteria(c => c.Name == trimmed || (slug != null && c.Slug == slug));
        if (exceptId is { } id)
        {
            AddCriteria(c => c.Id != id);
        }
    }
}
