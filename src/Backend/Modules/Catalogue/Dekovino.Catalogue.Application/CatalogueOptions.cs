using System.ComponentModel.DataAnnotations;

namespace Dekovino.Catalogue.Application;

/// <summary>Catalogue module settings, bound from <c>Catalogue</c>.</summary>
public sealed class CatalogueOptions
{
    public const string SectionName = "Catalogue";

    /// <summary>Upload purpose (Storage:UploadPolicies) for brand thumbnails.</summary>
    [Required]
    public string BrandThumbnailPurpose { get; set; } = "brand-thumbnail";

    /// <summary>Upload purpose for the shared category picture.</summary>
    [Required]
    public string CategoryThumbnailPurpose { get; set; } = "category-thumbnail";

    [Required]
    public string ProductImagePurpose { get; set; } = "product-image";

    [Required]
    public string BannerImagePurpose { get; set; } = "banner-image";

    [Required]
    public string ECataloguePurpose { get; set; } = "e-catalogue";

    /// <summary>Group given to products saved without one (the portal's "Supplied samples").</summary>
    [Required]
    public string DefaultProductGroup { get; set; } = "Supplied samples";

    [Range(1, 100)]
    public int MaxFinishesPerProduct { get; set; } = 20;

    /// <summary>Allowed banner links (regular expression). Default: internal storefront routes such as <c>#catalogue?brand=x</c>.</summary>
    [Required]
    public string BannerLinkPattern { get; set; } = "^#[a-z][a-z0-9/?=&%:._-]*$";

    /// <summary>Button text used when a banner is saved without one.</summary>
    [Required]
    public string DefaultBannerAction { get; set; } = "Explore";

    /// <summary>Most categories one brand can be in.</summary>
    [Range(1, 100)]
    public int MaxCategoriesPerBrand { get; set; } = 20;

    /// <summary>"Related samples" shown on a storefront product page (same brand).</summary>
    [Range(0, 24)]
    public int StoreRelatedProducts { get; set; } = 4;
}

/// <summary>Code kinds (configured under <c>Codes</c>) issued by this module.</summary>
public static class CatalogueCodeKinds
{
    public const string Brand = "brand";
    public const string Product = "product";
    public const string Banner = "banner";
    public const string ECatalogue = "e-catalogue";
}
