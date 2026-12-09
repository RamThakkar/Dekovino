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
    public const string PackageInactive = "billing.package_inactive";
    public const string PaymentsOff = "billing.payments_off";
    public const string AlreadyPaid = "billing.already_paid";
    public const string PaymentNotFound = "billing.payment_not_found";
    public const string PaymentNotVerified = "billing.payment_not_verified";
    public const string GatewayError = "billing.gateway_error";
    public const string UnknownPurpose = "billing.unknown_purpose";
    public const string InvoiceNotFound = "billing.invoice_not_found";
    public const string InvalidMonth = "billing.invalid_month";
}
