namespace Dekovino.Billing.Domain;

/// <summary>Error codes of the Billing module (returned as <c>errorCode</c>).</summary>
public static class BillingErrors
{
    public const string Required = "billing.required_field";
    public const string TooLong = "billing.field_too_long";
    public const string InvalidPrice = "billing.invalid_price";
    public const string InvalidValidity = "billing.invalid_validity";
    public const string PackageNotFound = "billing.package_not_found";
    public const string PackageNameTaken = "billing.package_name_taken";
}
