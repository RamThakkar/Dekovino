using System.Collections.Concurrent;
using System.Globalization;
using System.Text.Json;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;

namespace Dekovino.BuildingBlocks.Payments.Providers;

/// <summary>
/// A gateway for development and Swagger testing, with the same contract as a real one:
/// sessions are idempotent per key, a checkout is accepted only with a valid signature
/// (<see cref="SignCheckout"/>), and webhooks are HMAC-signed in the
/// <c>X-Fake-Signature</c> header. No money moves. It refuses to start outside Development.
/// </summary>
public sealed class FakePaymentGateway : IPaymentGateway
{
    public const string SignatureHeader = "X-Fake-Signature";

    private readonly ConcurrentDictionary<string, PaymentSession> _sessions = new(StringComparer.Ordinal);
    private readonly PaymentOptions _options;
    private readonly IClock _clock;

    public FakePaymentGateway(IOptions<PaymentOptions> options, IClock clock, IHostEnvironment environment)
    {
        ArgumentNullException.ThrowIfNull(options);
        ArgumentNullException.ThrowIfNull(environment);
        // No real money moves: development and the LocalStaging server only.
        if (environment.IsProduction())
        {
            throw new InvalidOperationException("Payments:Provider=Fake is not allowed in Production; configure a real gateway.");
        }

        _options = options.Value;
        _clock = clock;
    }

    public string Name => PaymentProviders.Fake;

    public Task<PaymentSession> CreateSessionAsync(CreatePaymentRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        if (request.AmountMinor <= 0)
        {
            throw new PaymentGatewayException("The amount must be more than 0.");
        }

        var session = _sessions.GetOrAdd(request.IdempotencyKey, _ =>
        {
            var orderId = $"fake_order_{Guid.NewGuid():N}";
            return new PaymentSession(
                Name,
                orderId,
                request.AmountMinor,
                request.Currency,
                new Dictionary<string, string>
                {
                    ["gateway"] = Name,
                    ["orderId"] = orderId,
                    ["amount"] = request.AmountMinor.ToString(CultureInfo.InvariantCulture),
                    ["currency"] = request.Currency,
                    ["methods"] = string.Join(',', _options.AllowedMethods),
                    ["reference"] = request.Reference,
                },
                _clock.UtcNow.AddMinutes(_options.SessionMinutes));
        });
        return Task.FromResult(session);
    }

    public Task<PaymentVerification> VerifyCheckoutAsync(CheckoutCallback callback, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(callback);
        var valid = Signatures.Matches(_options.Fake.Secret, CheckoutPayload(callback.GatewayOrderId, callback.GatewayPaymentId), callback.Signature);
        return Task.FromResult(valid
            ? new PaymentVerification(true, callback.GatewayPaymentId, PaymentMethod.Upi, null)
            : new PaymentVerification(false, null, null, "The checkout signature is not valid."));
    }

    public PaymentEvent? ReadWebhook(WebhookRequest webhook)
    {
        ArgumentNullException.ThrowIfNull(webhook);
        var signature = webhook.Headers.FirstOrDefault(h => string.Equals(h.Key, SignatureHeader, StringComparison.OrdinalIgnoreCase)).Value;
        return Signatures.Matches(_options.Fake.Secret, webhook.Body, signature)
            ? JsonSerializer.Deserialize<PaymentEvent>(webhook.Body, JsonSerializerOptions.Web)
            : null;
    }

    public Task<RefundResult> RefundAsync(RefundRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        return Task.FromResult(new RefundResult($"fake_refund_{request.IdempotencyKey}", RefundState.Processed));
    }

    /// <summary>The signature a fake checkout returns for an order and payment (for local testing).</summary>
    public string SignCheckout(string gatewayOrderId, string gatewayPaymentId) =>
        Signatures.HmacSha256Hex(_options.Fake.Secret, CheckoutPayload(gatewayOrderId, gatewayPaymentId));

    private static string CheckoutPayload(string orderId, string paymentId) => $"{orderId}|{paymentId}";
}
