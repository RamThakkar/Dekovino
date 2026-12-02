using System.Text;
using System.Text.RegularExpressions;
using Dekovino.BuildingBlocks.Abstractions.Entities;
using Dekovino.BuildingBlocks.Abstractions.Errors;

namespace Dekovino.Catalogue.Domain.Categories;

/// <summary>
/// A product category (Laminates, PVC Doors, ...), shared by every client. Managed
/// by Super Admin, never hard-coded. <see cref="Slug"/> is the stable id used in URLs
/// and imports; deactivated categories stay on existing brands but can't be chosen.
/// </summary>
public sealed partial class Category : Entity, IAggregateRoot, IAuditableEntity
{
    public const int SlugMaxLength = 64;
    public const int NameMaxLength = 100;

    private Category()
    {
        Slug = string.Empty;
        Name = string.Empty;
    }

    public string Slug { get; private set; }

    public string Name { get; private set; }

    public int SortOrder { get; private set; }

    public bool IsActive { get; private set; }

    public DateTimeOffset CreatedAtUtc { get; set; }

    public string? CreatedBy { get; set; }

    public DateTimeOffset? ModifiedAtUtc { get; set; }

    public string? ModifiedBy { get; set; }

    /// <param name="slug">Optional; derived from the name when empty.</param>
    /// <param name="name">Display name.</param>
    /// <param name="sortOrder">Position in lists (ascending).</param>
    public static Category Create(string? slug, string name, int sortOrder)
    {
        var category = new Category { Id = Guid.CreateVersion7(), IsActive = true };
        category.Update(name, sortOrder, isActive: true);
        category.Slug = NormalizeSlug(string.IsNullOrWhiteSpace(slug) ? SlugFrom(category.Name) : slug);
        return category;
    }

    public void Update(string name, int sortOrder, bool isActive)
    {
        Name = Text.Required(name, NameMaxLength, "Category name");
        SortOrder = sortOrder;
        IsActive = isActive;
    }

    /// <summary>"PVC &amp; WPC Doors" becomes "pvc-wpc-doors".</summary>
    public static string SlugFrom(string name)
    {
        var builder = new StringBuilder();
        foreach (var c in name.Trim().ToLowerInvariant())
        {
            if (char.IsAsciiLetterOrDigit(c))
            {
                builder.Append(c);
            }
            else if (builder.Length > 0 && builder[^1] != '-')
            {
                builder.Append('-');
            }
        }

        return builder.ToString().Trim('-');
    }

    private static string NormalizeSlug(string slug)
    {
        var value = slug.Trim().ToLowerInvariant();
        return value.Length is > 0 and <= SlugMaxLength && SlugPattern().IsMatch(value)
            ? value
            : throw new DomainException(
                "The category id must be lower-case letters, digits and dashes (up to 64).", CatalogueErrors.InvalidSlug);
    }

    [GeneratedRegex("^[a-z0-9]+(-[a-z0-9]+)*$")]
    private static partial Regex SlugPattern();
}
