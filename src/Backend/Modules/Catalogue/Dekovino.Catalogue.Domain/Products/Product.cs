using Dekovino.BuildingBlocks.Abstractions.Entities;
using Dekovino.BuildingBlocks.Abstractions.Errors;
using Dekovino.BuildingBlocks.Abstractions.Values;

namespace Dekovino.Catalogue.Domain.Products;

/// <summary>Where a product sits: client (tenant) → category → brand → optional e-catalogue.</summary>
public sealed record ProductPlacement(Guid CategoryId, Guid BrandId, Guid? CatalogueId);

/// <summary>Editable details of a product (design).</summary>
public sealed record ProductDetails(
    string Name,
    string DesignCode,
    string? Group,
    string? Description,
    string? Dimensions,
    IReadOnlyList<string> Finishes,
    int? Quantity,
    Discount? Discount,
    PublicationStatus Status);

/// <summary>
/// A product (a laminate design) of one client. The design code (the sample or
/// source code) is unique per client. Placement rules (the brand covers the
/// category; the e-catalogue matches client, category and brand) are checked by
/// the application service, which can see brands and catalogues.
/// </summary>
public sealed class Product : CatalogueEntity, ITenantOwned
{
    public const int NameMaxLength = 200;
    public const int DesignCodeMaxLength = 64;
    public const int GroupMaxLength = 100;
    public const int DescriptionMaxLength = 2000;
    public const int DimensionsMaxLength = 100;
    public const int FinishMaxLength = 50;

    private Product()
    {
        Code = string.Empty;
        Name = string.Empty;
        DesignCode = string.Empty;
        Group = string.Empty;
        ImageKey = string.Empty;
    }

    public Guid TenantId { get; set; }

    public Guid ClientId => TenantId;

    public string Code { get; private set; }

    public Guid CategoryId { get; private set; }

    public Guid BrandId { get; private set; }

    public Guid? CatalogueId { get; private set; }

    public string Name { get; private set; }

    public string DesignCode { get; private set; }

    public string Group { get; private set; }

    public string? Description { get; private set; }

    public string? Dimensions { get; private set; }

    public List<string> Finishes { get; private set; } = [];

    public int? Quantity { get; private set; }

    public Discount? Discount { get; private set; }

    public PublicationStatus Status { get; private set; }

    /// <summary>Storage key of the full image (public).</summary>
    public string ImageKey { get; private set; }

    /// <summary>Storage key of a smaller preview image, when the portal sends one.</summary>
    public string? ThumbnailKey { get; private set; }

    /// <summary>Storage key of the full-sheet picture shown in the storefront's "Full sheet view" pop-up (optional).</summary>
    public string? FullSheetKey { get; private set; }

    public static Product Create(
        string code,
        Guid clientId,
        ProductPlacement placement,
        ProductDetails details,
        string defaultGroup,
        int maxFinishes,
        string imageKey,
        string? thumbnailKey,
        string? fullSheetKey = null)
    {
        if (clientId == Guid.Empty)
        {
            throw new DomainException("A product must belong to a client.", CatalogueErrors.Required);
        }

        var product = new Product
        {
            Id = Guid.CreateVersion7(),
            TenantId = clientId,
            Code = Text.Required(code, CodeMaxLength, "Code"),
        };
        product.Place(placement);
        product.Update(details, defaultGroup, maxFinishes);
        product.ReplaceImages(imageKey, thumbnailKey, fullSheetKey);
        return product;
    }

    public void Place(ProductPlacement placement)
    {
        ArgumentNullException.ThrowIfNull(placement);
        if (placement.CategoryId == Guid.Empty || placement.BrandId == Guid.Empty)
        {
            throw new DomainException("Choose a category and a brand.", CatalogueErrors.Required);
        }

        CategoryId = placement.CategoryId;
        BrandId = placement.BrandId;
        CatalogueId = placement.CatalogueId;
    }

    public void Update(ProductDetails details, string defaultGroup, int maxFinishes)
    {
        ArgumentNullException.ThrowIfNull(details);
        Name = Text.Required(details.Name, NameMaxLength, "Product name");
        DesignCode = Text.Required(details.DesignCode, DesignCodeMaxLength, "Design code");
        Group = Text.Optional(details.Group, GroupMaxLength, "Group") ?? Text.Required(defaultGroup, GroupMaxLength, "Group");
        Description = Text.Optional(details.Description, DescriptionMaxLength, "Description");
        Dimensions = Text.Optional(details.Dimensions, DimensionsMaxLength, "Dimensions");

        var finishes = (details.Finishes ?? [])
            .Select(f => Text.Optional(f, FinishMaxLength, "Finish"))
            .OfType<string>()
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();
        if (finishes.Count > maxFinishes)
        {
            throw new DomainException($"A product can have at most {maxFinishes} finishes.", CatalogueErrors.TooMany);
        }

        Finishes = finishes;

        if (details.Quantity is < 0)
        {
            throw new DomainException("Quantity cannot be negative.", CatalogueErrors.InvalidNumber);
        }

        Quantity = details.Quantity;
        Discount = details.Discount;
        Status = details.Status;
    }

    /// <summary>Replaces the images; returns the keys no longer used so the caller can delete those files.</summary>
    public IReadOnlyList<string> ReplaceImages(string imageKey, string? thumbnailKey, string? fullSheetKey = null)
    {
        var replaced = new[] { ImageKey, ThumbnailKey, FullSheetKey }
            .Where(k => !string.IsNullOrEmpty(k) && k != imageKey && k != thumbnailKey && k != fullSheetKey)
            .Select(k => k!)
            .ToList();

        ImageKey = Text.Required(imageKey, FileKeyMaxLength, "Image");
        ThumbnailKey = Text.Optional(thumbnailKey, FileKeyMaxLength, "Thumbnail");
        FullSheetKey = Text.Optional(fullSheetKey, FileKeyMaxLength, "Full sheet view");
        return replaced;
    }
}
