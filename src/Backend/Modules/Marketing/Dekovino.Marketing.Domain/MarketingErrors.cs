namespace Dekovino.Marketing.Domain;

/// <summary>Error codes of the Marketing module (returned as <c>errorCode</c>).</summary>
public static class MarketingErrors
{
    public const string Required = "marketing.required_field";
    public const string TooLong = "marketing.field_too_long";
    public const string ExpiryInPast = "marketing.expiry_in_past";
    public const string CatalogueRequired = "marketing.catalogue_required";
    public const string NotFound = "marketing.promotion_not_found";
    public const string ClientNotFound = "marketing.client_not_found";
    public const string NameTaken = "marketing.name_taken";
}
