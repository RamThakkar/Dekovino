using System.ComponentModel.DataAnnotations;

namespace Dekovino.Catalogue.Application;

/// <summary>Catalogue module settings, bound from <c>Catalogue</c>.</summary>
public sealed class CatalogueOptions
{
    public const string SectionName = "Catalogue";

    /// <summary>Upload purpose (Storage:UploadPolicies) for brand thumbnails.</summary>
    [Required]
    public string BrandThumbnailPurpose { get; set; } = "brand-thumbnail";

    /// <summary>Most categories one brand can be in.</summary>
    [Range(1, 100)]
    public int MaxCategoriesPerBrand { get; set; } = 20;
}

/// <summary>Code kinds (configured under <c>Codes</c>) issued by this module.</summary>
public static class CatalogueCodeKinds
{
    public const string Brand = "brand";
}
