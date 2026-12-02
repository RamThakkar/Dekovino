namespace Dekovino.Catalogue.Application.Categories;

public sealed record CategoryDto(Guid Id, string Slug, string Name, int SortOrder, bool IsActive);

/// <summary>New category; <see cref="Slug"/> is derived from the name when empty.</summary>
public sealed record CreateCategoryRequest(string Name, string? Slug, int SortOrder);

public sealed record UpdateCategoryRequest(string Name, int SortOrder, bool IsActive);
