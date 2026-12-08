namespace Dekovino.BuildingBlocks.Payments;

/// <summary>How the customer paid. The platform accepts the methods in <c>Payments:AllowedMethods</c> (card and UPI).</summary>
public enum PaymentMethod
{
    Card = 0,
    Upi = 1,
    NetBanking = 2,
    Wallet = 3,
    Other = 9,
}

public enum PaymentEventType
{
    /// <summary>The money was captured.</summary>
    Captured = 0,

    /// <summary>The attempt failed or was abandoned.</summary>
    Failed = 1,

    /// <summary>A refund completed.</summary>
    Refunded = 2,

    /// <summary>A genuine gateway event the platform doesn't act on (acknowledged, only logged).</summary>
    Other = 9,
}

public enum RefundState
{
    Pending = 0,
    Processed = 1,
    Failed = 2,
}

/// <summary>
/// Start a payment for <see cref="Reference"/> (e.g. an order code). Amounts are in the
/// currency's minor unit (paise). <see cref="IdempotencyKey"/> makes a retried call return
/// the same gateway order instead of creating a second one.
/// </summary>
public sealed record CreatePaymentRequest(
    string Reference,
    long AmountMinor,
    string Currency,
    string IdempotencyKey,
    string? CustomerName = null,
    string? CustomerEmail = null,
    string? CustomerMobile = null,
    IReadOnlyDictionary<string, string>? Metadata = null);

/// <summary>
/// The gateway's order. <see cref="CheckoutData"/> is what the app hands to the gateway's
/// checkout SDK (key id, order id, amount, allowed methods); it holds no secrets.
/// </summary>
public sealed record PaymentSession(
    string Gateway,
    string GatewayOrderId,
    long AmountMinor,
    string Currency,
    IReadOnlyDictionary<string, string> CheckoutData,
    DateTimeOffset? ExpiresAtUtc);

/// <summary>What the checkout returns to the app after paying, sent to the backend for verification.</summary>
public sealed record CheckoutCallback(string GatewayOrderId, string GatewayPaymentId, string Signature);

/// <summary>The verified result of a checkout: never trust the app's word that a payment succeeded.</summary>
public sealed record PaymentVerification(bool Verified, string? GatewayPaymentId, PaymentMethod? Method, string? FailureReason);

/// <summary>A webhook as received: the raw body (signatures cover the exact bytes) and its headers.</summary>
public sealed record WebhookRequest(string Body, IReadOnlyDictionary<string, string> Headers);

/// <summary>
/// A verified gateway event. <see cref="EventId"/> is unique per event: store it and ignore
/// repeats, because gateways deliver webhooks at least once.
/// </summary>
public sealed record PaymentEvent(
    string EventId,
    PaymentEventType Type,
    string GatewayOrderId,
    string? GatewayPaymentId,
    long AmountMinor,
    string Currency,
    PaymentMethod? Method,
    DateTimeOffset OccurredAtUtc);

public sealed record RefundRequest(string GatewayPaymentId, long AmountMinor, string IdempotencyKey, string? Reason = null);

public sealed record RefundResult(string GatewayRefundId, RefundState State);

/// <summary>
/// One payment gateway (Razorpay, Cashfree, ...), chosen by <c>Payments:Provider</c>.
/// Calls are synchronous with the user's request: the app waits for the session and for
/// the verification. Webhooks are the source of truth for captures and refunds; the
/// checkout callback only lets the app show the result immediately.
/// </summary>
public interface IPaymentGateway
{
    /// <summary>Provider name stored with payments (e.g. <c>Razorpay</c>).</summary>
    string Name { get; }

    Task<PaymentSession> CreateSessionAsync(CreatePaymentRequest request, CancellationToken cancellationToken = default);

    Task<PaymentVerification> VerifyCheckoutAsync(CheckoutCallback callback, CancellationToken cancellationToken = default);

    /// <summary>The event in a webhook, or null when its signature is not valid (answer 401 and ignore it).</summary>
    PaymentEvent? ReadWebhook(WebhookRequest webhook);

    Task<RefundResult> RefundAsync(RefundRequest request, CancellationToken cancellationToken = default);
}

/// <summary>A gateway call failed: rejected (bad amount, unknown payment) or unavailable (<see cref="Retryable"/>).</summary>
public sealed class PaymentGatewayException : Exception
{
    public PaymentGatewayException()
    {
    }

    public PaymentGatewayException(string message)
        : base(message)
    {
    }

    public PaymentGatewayException(string message, Exception innerException)
        : base(message, innerException)
    {
    }

    /// <summary>Whether retrying the same call (with the same idempotency key) may succeed.</summary>
    public bool Retryable { get; init; }
}
