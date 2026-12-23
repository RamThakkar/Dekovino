namespace Dekovino.Catalogue.Application.Categories;

public sealed record CategoryDto(Guid Id, string Slug, string Name, int SortOrder, bool IsActive, Uri? ThumbnailUrl = null);

/// <summary>New category; <see cref="Slug"/> is derived from the name when empty.</summary>
public sealed record CreateCategoryRequest(string Name, string? Slug, int SortOrder, string? ThumbnailUploadKey = null);

/// <summary>Edit a category; <see cref="ThumbnailUploadKey"/> replaces its picture when given, otherwise the picture is kept.</summary>
public sealed record UpdateCategoryRequest(string Name, int SortOrder, bool IsActive, string? ThumbnailUploadKey = null);
