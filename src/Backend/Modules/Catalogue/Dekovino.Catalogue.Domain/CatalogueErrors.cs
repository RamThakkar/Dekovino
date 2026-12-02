namespace Dekovino.Catalogue.Domain;

/// <summary>Error codes of the Catalogue module (returned as <c>errorCode</c>).</summary>
public static class CatalogueErrors
{
    public const string Required = "catalogue.required_field";
    public const string TooLong = "catalogue.field_too_long";
    public const string InvalidSlug = "catalogue.invalid_slug";
    public const string CategoryNotFound = "catalogue.category_not_found";
    public const string CategoryTaken = "catalogue.category_taken";
    public const string UnknownCategory = "catalogue.unknown_category";
    public const string BrandNotFound = "catalogue.brand_not_found";
    public const string BrandNameTaken = "catalogue.brand_name_taken";
    public const string BrandNeedsCategory = "catalogue.brand_needs_category";
    public const string InvalidAccessPeriod = "catalogue.invalid_access_period";
    public const string ActivationInPast = "catalogue.activation_in_past";
    public const string ClientNotFound = "catalogue.client_not_found";
}
