namespace Dekovino.Catalogue.Domain;

/// <summary>Error codes of the Catalogue module (returned as <c>errorCode</c>).</summary>
public static class CatalogueErrors
{
    public const string Required = "catalogue.required_field";
    public const string TooLong = "catalogue.field_too_long";
    public const string InvalidSlug = "catalogue.invalid_slug";
    public const string CategoryNotFound = "catalogue.category_not_found";
    public const string CategoryTaken = "catalogue.category_taken";
    public const string CategoryInUse = "catalogue.category_in_use";
    public const string UnknownCategory = "catalogue.unknown_category";
    public const string BrandNotFound = "catalogue.brand_not_found";
    public const string BrandNameTaken = "catalogue.brand_name_taken";
    public const string BrandNeedsCategory = "catalogue.brand_needs_category";
    public const string InvalidAccessPeriod = "catalogue.invalid_access_period";
    public const string ActivationInPast = "catalogue.activation_in_past";
    public const string BrandAlreadyRevoked = "catalogue.brand_already_revoked";
    public const string ClientNotFound = "catalogue.client_not_found";
    public const string ProductNotFound = "catalogue.product_not_found";
    public const string DesignCodeTaken = "catalogue.design_code_taken";
    public const string BrandNotInCategory = "catalogue.brand_not_in_category";
    public const string ProductMismatch = "catalogue.product_mismatch";
    public const string CatalogueMismatch = "catalogue.catalogue_mismatch";
    public const string ECatalogueNotFound = "catalogue.e_catalogue_not_found";
    public const string BannerNotFound = "catalogue.banner_not_found";
    public const string BannerExpiryInPast = "catalogue.banner_expiry_in_past";
    public const string InvalidNumber = "catalogue.invalid_number";
    public const string TooMany = "catalogue.too_many_values";
}
