namespace Dekovino.Billing.Contracts;

/// <summary>
/// Something a customer pays for online. <see cref="Purpose"/> names the selling module's
/// <see cref="IPaymentTarget"/> (e.g. <c>order</c>, <c>package</c>); <see cref="Details"/> come back
/// unchanged when the payment is captured (e.g. the promo code used). Once paid, Billing issues
/// the tax invoice from <see cref="Line"/>, the customer's details and <see cref="Invoice"/>.
/// </summary>
public sealed record PaymentRequest(
    string Purpose,
    Guid RelatedId,
    string Reference,
    decimal Amount,
    Guid CustomerUserId,
    string? CustomerName,
    string? CustomerMobile,
    string? CustomerEmail,
    IReadOnlyDictionary<string, string>? Details = null,
    TaxInvoiceDetails? Invoice = null,
    InvoiceLine? Line = null,
    string? CustomerAddress = null,
    string? CustomerPincode = null);

/// <summary>
/// The customer's choices for the tax invoice, all optional. <see cref="StateCode"/>: the GST
/// state of supply (two digits, e.g. <c>24</c> for Gujarat). With a <see cref="Gstin"/>, the
/// invoice is made out to the business (<see cref="CompanyName"/>, <see cref="BillingAddress"/>)
/// so it can claim the GST back.
/// </summary>
public sealed record TaxInvoiceDetails(string? StateCode = null, string? CompanyName = null, string? Gstin = null, string? BillingAddress = null);

/// <summary>What the invoice lists: a description, the quantity, and any discount already taken off the amount.</summary>
public sealed record InvoiceLine(string Description, decimal Quantity, decimal Discount = 0);

/// <summary>Lengths of the tax invoice fields (the request validators use them).</summary>
public static class TaxInvoiceLimits
{
    public const int CompanyNameMaxLength = 200;
    public const int BillingAddressMaxLength = 500;
}

/// <summary>What the app needs to open the gateway's checkout (<see cref="CheckoutData"/> is gateway-specific).</summary>
public sealed record PaymentSessionDto(
    Guid PaymentId,
    string Code,
    string Gateway,
    string GatewayOrderId,
    decimal Amount,
    string Currency,
    IReadOnlyDictionary<string, string> CheckoutData,
    DateTimeOffset? ExpiresAtUtc);

/// <summary>A captured payment, handed to its <see cref="IPaymentTarget"/>.</summary>
public sealed record PaidPayment(
    Guid PaymentId,
    string Code,
    string Purpose,
    Guid RelatedId,
    decimal Amount,
    string Currency,
    Guid CustomerUserId,
    IReadOnlyDictionary<string, string> Details,
    DateTimeOffset PaidAtUtc);

/// <summary>Starts online payments (the Billing module records them and talks to the gateway).</summary>
public interface IPayments
{
    /// <summary>Opens a gateway session; 409 when payments are off or this was already paid.</summary>
    Task<PaymentSessionDto> StartAsync(PaymentRequest request, CancellationToken cancellationToken = default);
}

/// <summary>
/// Implemented by a module that sells something: told once a payment of its <see cref="Purpose"/>
/// is captured. Must be idempotent (it can be called again after a failure).
/// </summary>
public interface IPaymentTarget
{
    string Purpose { get; }

    Task OnPaidAsync(PaidPayment payment, CancellationToken cancellationToken = default);
}

/// <summary>Premium packages a customer bought (e.g. a custom design), used once each.</summary>
public interface IPackageEntitlements
{
    /// <summary>
    /// Uses the customer's oldest valid, unused purchase of <paramref name="packageId"/> for
    /// <paramref name="relatedId"/>; returns the purchase id, or null when there is none.
    /// </summary>
    Task<Guid?> UseAsync(Guid customerUserId, Guid packageId, string usedFor, Guid relatedId, CancellationToken cancellationToken = default);

    /// <summary>Gives a used purchase back (the request it was used for could not be saved).</summary>
    Task ReleaseAsync(Guid purchaseId, CancellationToken cancellationToken = default);
}
