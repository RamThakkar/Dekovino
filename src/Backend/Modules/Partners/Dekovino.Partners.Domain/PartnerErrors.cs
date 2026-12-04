namespace Dekovino.Partners.Domain;

/// <summary>Error codes of the Partners module (returned as <c>errorCode</c>).</summary>
public static class PartnerErrors
{
    public const string InvalidAccessPeriod = "partner.invalid_access_period";
    public const string RenewalInPast = "partner.renewal_in_past";
    public const string AlreadyRevoked = "partner.already_revoked";
    public const string NotRevoked = "partner.not_revoked";
    public const string Required = "partner.required_field";
    public const string TooLong = "partner.field_too_long";
    public const string InvalidPhone = "partner.invalid_phone";
    public const string EmailTaken = "partner.email_taken";
    public const string MobileTaken = "partner.mobile_taken";
    public const string ClientNotFound = "partner.client_not_found";
    public const string DealerNotFound = "partner.dealer_not_found";
    public const string ClientHasDealers = "partner.client_has_dealers";
    public const string NoBrands = "partner.dealer_needs_brand";
    public const string UnknownBrand = "partner.unknown_brand";
    public const string NoServiceArea = "partner.dealer_needs_pincode";
    public const string InvalidPincode = "partner.invalid_pincode";
    public const string NoAccount = "partner.no_account";
    public const string NotPendingActivation = "partner.not_pending_activation";
}
