using Dekovino.BuildingBlocks.Abstractions.Entities;
using Dekovino.BuildingBlocks.Abstractions.Errors;

namespace Dekovino.Billing.Domain.Payments;

public enum PaymentStatus
{
    /// <summary>The gateway session is open; the customer hasn't paid (yet).</summary>
    Pending = 0,

    /// <summary>Captured by the gateway.</summary>
    Paid = 1,

    Failed = 2,

    /// <summary>Captured, but what it paid for was already paid (e.g. a double tap): given back automatically.</summary>
    Refunded = 3,
}

/// <summary>
/// One online payment by a customer through the gateway, for something another module sells
/// (<see cref="Purpose"/> and <see cref="RelatedId"/>, e.g. an order). Amounts are in the
/// platform currency. <see cref="FulfilledAtUtc"/>: the selling module has recorded it, so a
/// captured payment is handed over again until that succeeds.
/// </summary>
public sealed class Payment : AuditableAggregate
{
    public const int CodeMaxLength = 32;
    public const int PurposeMaxLength = 32;
    public const int ReferenceMaxLength = 64;
    public const int GatewayMaxLength = 32;
    public const int GatewayIdMaxLength = 100;
    public const int ReasonMaxLength = 300;

    private Payment()
    {
        Code = string.Empty;
        Purpose = string.Empty;
        Reference = string.Empty;
        Currency = string.Empty;
        Gateway = string.Empty;
        GatewayOrderId = string.Empty;
        Details = new Dictionary<string, string>();
    }

    public string Code { get; private set; }

    public string Purpose { get; private set; }

    public Guid RelatedId { get; private set; }

    /// <summary>What it pays for, as people read it (e.g. the order code).</summary>
    public string Reference { get; private set; }

    public Guid CustomerUserId { get; private set; }

    public decimal Amount { get; private set; }

    public string Currency { get; private set; }

    public string Gateway { get; private set; }

    public string GatewayOrderId { get; private set; }

    public string? GatewayPaymentId { get; private set; }

    public string? Method { get; private set; }

    public PaymentStatus Status { get; private set; }

    public string? FailureReason { get; private set; }

    /// <summary>The selling module's own values (e.g. the promo code), handed back when paid.</summary>
    public Dictionary<string, string> Details { get; private set; }

    public DateTimeOffset? PaidAtUtc { get; private set; }

    public DateTimeOffset? FulfilledAtUtc { get; private set; }

    /// <summary>What the tax invoice needs once this is paid (buyer, line, the customer's GST choices).</summary>
    public PaymentInvoiceInput? Invoice { get; private set; }

    public static Payment Start(
        string code,
        string purpose,
        Guid relatedId,
        string reference,
        Guid customerUserId,
        decimal amount,
        string currency,
        string gateway,
        string gatewayOrderId,
        IReadOnlyDictionary<string, string>? details,
        PaymentInvoiceInput? invoice = null)
    {
        if (amount <= 0)
        {
            throw new DomainException("The amount must be more than 0.", BillingErrors.InvalidPrice);
        }

        if (relatedId == Guid.Empty || customerUserId == Guid.Empty)
        {
            throw new DomainException("A payment needs what it is for and who pays.", BillingErrors.Required);
        }

        return new Payment
        {
            Id = Guid.CreateVersion7(),
            Code = Text(code, CodeMaxLength),
            Purpose = Text(purpose, PurposeMaxLength),
            RelatedId = relatedId,
            Reference = Text(reference, ReferenceMaxLength),
            CustomerUserId = customerUserId,
            Amount = decimal.Round(amount, 2),
            Currency = Text(currency, 3),
            Gateway = Text(gateway, GatewayMaxLength),
            GatewayOrderId = Text(gatewayOrderId, GatewayIdMaxLength),
            Status = PaymentStatus.Pending,
            Details = details is null ? new Dictionary<string, string>() : new Dictionary<string, string>(details),
            Invoice = invoice,
        };
    }

    /// <summary>Records the capture; false when it was already recorded.</summary>
    public bool MarkPaid(string gatewayPaymentId, string? method, DateTimeOffset now)
    {
        if (Status is PaymentStatus.Paid or PaymentStatus.Refunded)
        {
            return false;
        }

        GatewayPaymentId = Text(gatewayPaymentId, GatewayIdMaxLength);
        Method = method;
        Status = PaymentStatus.Paid;
        FailureReason = null;
        PaidAtUtc = now;
        return true;
    }

    /// <summary>A failed attempt; the customer can try again in the same session.</summary>
    public void MarkFailed(string? reason)
    {
        if (Status is PaymentStatus.Paid or PaymentStatus.Refunded)
        {
            return;
        }

        Status = PaymentStatus.Failed;
        FailureReason = string.IsNullOrWhiteSpace(reason) ? null : reason.Trim()[..Math.Min(reason.Trim().Length, ReasonMaxLength)];
    }

    public void MarkFulfilled(DateTimeOffset now) => FulfilledAtUtc ??= now;

    /// <summary>
    /// A captured payment for something already paid, given back to the customer. It is never
    /// handed to the seller (<see cref="FulfilledAtUtc"/> is set) and gets no invoice.
    /// </summary>
    public void MarkRefunded(string reason, DateTimeOffset now)
    {
        if (Status != PaymentStatus.Paid)
        {
            throw new DomainException("Only a captured payment can be refunded.", BillingErrors.Required);
        }

        Status = PaymentStatus.Refunded;
        FailureReason = reason.Trim()[..Math.Min(reason.Trim().Length, ReasonMaxLength)];
        FulfilledAtUtc ??= now;
    }

    private static string Text(string? value, int maxLength) =>
        !string.IsNullOrWhiteSpace(value) && value.Trim().Length <= maxLength
            ? value.Trim()
            : throw new DomainException($"A payment value is missing or longer than {maxLength} characters.", BillingErrors.Required);
}

/// <summary>
/// The invoice details kept with a payment until it is paid. Buyer* are the customer's own
/// details (and the delivery address for an order); StateCode, CompanyName, Gstin and
/// BillingAddress are what the customer chose for the invoice.
/// </summary>
public sealed record PaymentInvoiceInput(
    string? BuyerName,
    string? BuyerEmail,
    string? BuyerMobile,
    string? BuyerAddress,
    string? BuyerPincode,
    string? StateCode,
    string? CompanyName,
    string? Gstin,
    string? BillingAddress,
    string? Description,
    decimal Quantity,
    decimal Discount);
