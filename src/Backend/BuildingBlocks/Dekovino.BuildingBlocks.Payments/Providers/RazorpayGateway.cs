using System.Globalization;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.Extensions.Options;

namespace Dekovino.BuildingBlocks.Payments.Providers;

/// <summary>
/// Razorpay: a session is a Razorpay order; the browser opens Razorpay Checkout with
/// <see cref="PaymentSession.CheckoutData"/> and returns order id, payment id and signature,
/// which are verified with the key secret. Webhooks (<c>payment.captured</c>,
/// <c>payment.failed</c>, <c>refund.processed</c>) are verified with the webhook secret and
/// are the source of truth. Payments must be auto-captured (Razorpay dashboard setting).
/// </summary>
internal sealed class RazorpayGateway : IPaymentGateway
{
    public const string HttpClientName = "payments-razorpay";

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
    };

    private readonly HttpClient _http;
    private readonly PaymentOptions _options;

    public RazorpayGateway(HttpClient http, IOptions<PaymentOptions> options)
    {
        ArgumentNullException.ThrowIfNull(http);
        ArgumentNullException.ThrowIfNull(options);
        _options = options.Value;
        _http = http;
        _http.BaseAddress = new Uri(_options.Razorpay.BaseUrl.EndsWith('/') ? _options.Razorpay.BaseUrl : _options.Razorpay.BaseUrl + "/");
        var credentials = Convert.ToBase64String(Encoding.UTF8.GetBytes($"{_options.Razorpay.KeyId}:{_options.Razorpay.KeySecret}"));
        _http.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Basic", credentials);
    }

    public string Name => PaymentProviders.Razorpay;

    public Task<PaymentSession> CreateSessionAsync(CreatePaymentRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        if (request.AmountMinor <= 0)
        {
            throw new PaymentGatewayException("The amount must be more than zero.");
        }

        return PaymentsTelemetry.TraceAsync(Name, "create-session", async () =>
        {
            var notes = new Dictionary<string, string>(request.Metadata ?? new Dictionary<string, string>()) { ["reference"] = request.Reference };
            // Razorpay keeps up to 15 notes of 256 characters; the receipt is at most 40.
            var body = new
            {
                amount = request.AmountMinor,
                currency = request.Currency,
                receipt = request.IdempotencyKey.Length <= 40 ? request.IdempotencyKey : request.IdempotencyKey[..40],
                notes = notes.Take(15).ToDictionary(n => n.Key, n => n.Value.Length <= 256 ? n.Value : n.Value[..256]),
            };
            var order = await SendAsync<RazorpayOrder>(HttpMethod.Post, "orders", body, cancellationToken).ConfigureAwait(false);
            var checkout = new Dictionary<string, string>
            {
                ["gateway"] = Name,
                ["keyId"] = _options.Razorpay.KeyId,
                ["orderId"] = order.Id,
                ["amount"] = order.Amount.ToString(CultureInfo.InvariantCulture),
                ["currency"] = order.Currency,
                ["name"] = _options.Razorpay.MerchantName,
                ["description"] = request.Reference,
                ["methods"] = string.Join(',', _options.AllowedMethods),
                ["reference"] = request.Reference,
            };
            AddIfSet(checkout, "prefillName", request.CustomerName);
            AddIfSet(checkout, "prefillEmail", request.CustomerEmail);
            AddIfSet(checkout, "prefillContact", request.CustomerMobile);
            return new PaymentSession(Name, order.Id, order.Amount, order.Currency, checkout, DateTimeOffset.UtcNow.AddMinutes(_options.SessionMinutes));
        });
    }

    public async Task<PaymentVerification> VerifyCheckoutAsync(CheckoutCallback callback, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(callback);
        if (!Signatures.Matches(_options.Razorpay.KeySecret, $"{callback.GatewayOrderId}|{callback.GatewayPaymentId}", callback.Signature))
        {
            return new PaymentVerification(false, null, null, "The checkout signature is not valid.");
        }

        // The signature proves the payment; the method is a detail, so a failed lookup doesn't fail it.
        PaymentMethod? method = null;
        try
        {
            var payment = await PaymentsTelemetry.TraceAsync(Name, "fetch-payment",
                () => SendAsync<RazorpayPayment>(HttpMethod.Get, $"payments/{Uri.EscapeDataString(callback.GatewayPaymentId)}", null, cancellationToken)).ConfigureAwait(false);
            method = MethodOf(payment.Method);
        }
        catch (PaymentGatewayException)
        {
            // Keep the verified result; the webhook brings the method too.
        }

        return new PaymentVerification(true, callback.GatewayPaymentId, method, null);
    }

    public PaymentEvent? ReadWebhook(WebhookRequest webhook)
    {
        ArgumentNullException.ThrowIfNull(webhook);
        var signature = Header(webhook, "X-Razorpay-Signature");
        if (!Signatures.Matches(_options.Razorpay.WebhookSecret, webhook.Body, signature))
        {
            return null;
        }

        RazorpayEvent? body;
        try
        {
            body = JsonSerializer.Deserialize<RazorpayEvent>(webhook.Body, Json);
        }
        catch (JsonException)
        {
            return null;
        }

        if (body is null)
        {
            return null;
        }

        var payment = body.Payload?.Payment?.Entity;
        var refund = body.Payload?.Refund?.Entity;
        var type = body.Event switch
        {
            "payment.captured" or "order.paid" => PaymentEventType.Captured,
            "payment.failed" => PaymentEventType.Failed,
            "refund.processed" => PaymentEventType.Refunded,
            _ => PaymentEventType.Other,
        };
        var eventId = Header(webhook, "X-Razorpay-Event-Id") ?? $"{body.Event}:{payment?.Id ?? refund?.Id}";
        var occurred = DateTimeOffset.FromUnixTimeSeconds(body.CreatedAt is > 0 ? body.CreatedAt.Value : DateTimeOffset.UtcNow.ToUnixTimeSeconds());
        return new PaymentEvent(eventId, type, payment?.OrderId ?? string.Empty, payment?.Id ?? refund?.PaymentId,
            refund?.Amount ?? payment?.Amount ?? 0, payment?.Currency ?? refund?.Currency ?? "INR", MethodOf(payment?.Method), occurred);
    }

    public Task<RefundResult> RefundAsync(RefundRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        return PaymentsTelemetry.TraceAsync(Name, "refund", async () =>
        {
            var body = new
            {
                amount = request.AmountMinor,
                receipt = request.IdempotencyKey.Length <= 40 ? request.IdempotencyKey : request.IdempotencyKey[..40],
                notes = request.Reason is null ? null : new Dictionary<string, string> { ["reason"] = request.Reason.Length <= 256 ? request.Reason : request.Reason[..256] },
            };
            var refund = await SendAsync<RazorpayRefund>(HttpMethod.Post, $"payments/{Uri.EscapeDataString(request.GatewayPaymentId)}/refund", body, cancellationToken)
                .ConfigureAwait(false);
            var state = refund.Status switch
            {
                "processed" => RefundState.Processed,
                "failed" => RefundState.Failed,
                _ => RefundState.Pending,
            };
            return new RefundResult(refund.Id, state);
        });
    }

    private async Task<T> SendAsync<T>(HttpMethod method, string path, object? body, CancellationToken cancellationToken)
    {
        using var request = new HttpRequestMessage(method, path) { Content = body is null ? null : JsonContent.Create(body, options: Json) };
        HttpResponseMessage response;
        try
        {
            response = await _http.SendAsync(request, cancellationToken).ConfigureAwait(false);
        }
        catch (Exception ex) when (ex is HttpRequestException || (ex is TaskCanceledException && !cancellationToken.IsCancellationRequested))
        {
            throw new PaymentGatewayException("Razorpay could not be reached.", ex) { Retryable = true };
        }

        using (response)
        {
            if (!response.IsSuccessStatusCode)
            {
                var error = await response.Content.ReadFromJsonAsync<RazorpayErrorBody>(Json, cancellationToken).ConfigureAwait(false);
                var retryable = response.StatusCode is HttpStatusCode.TooManyRequests or >= HttpStatusCode.InternalServerError;
                throw new PaymentGatewayException($"Razorpay refused the request ({(int)response.StatusCode}): {error?.Error?.Description ?? "no detail"}")
                {
                    Retryable = retryable,
                };
            }

            return await response.Content.ReadFromJsonAsync<T>(Json, cancellationToken).ConfigureAwait(false)
                ?? throw new PaymentGatewayException("Razorpay returned an empty answer.");
        }
    }

    private static PaymentMethod? MethodOf(string? method) => method switch
    {
        null or "" => null,
        "card" => PaymentMethod.Card,
        "upi" => PaymentMethod.Upi,
        "netbanking" => PaymentMethod.NetBanking,
        "wallet" => PaymentMethod.Wallet,
        _ => PaymentMethod.Other,
    };

    private static string? Header(WebhookRequest webhook, string name) =>
        webhook.Headers.FirstOrDefault(h => string.Equals(h.Key, name, StringComparison.OrdinalIgnoreCase)).Value;

    private static void AddIfSet(Dictionary<string, string> values, string key, string? value)
    {
        if (!string.IsNullOrWhiteSpace(value))
        {
            values[key] = value;
        }
    }

    private sealed record RazorpayOrder(string Id, long Amount, string Currency);

    private sealed record RazorpayPayment(string Id, string? Method);

    private sealed record RazorpayRefund(string Id, string? Status);

    private sealed record RazorpayErrorBody(RazorpayError? Error);

    private sealed record RazorpayError(string? Code, string? Description);

    private sealed record RazorpayEvent(string? Event, RazorpayPayload? Payload, [property: JsonPropertyName("created_at")] long? CreatedAt);

    private sealed record RazorpayPayload(RazorpayEntity<RazorpayPaymentEntity>? Payment, RazorpayEntity<RazorpayRefundEntity>? Refund);

    private sealed record RazorpayEntity<T>(T? Entity);

    private sealed record RazorpayPaymentEntity(
        string? Id,
        [property: JsonPropertyName("order_id")] string? OrderId,
        long Amount,
        string? Currency,
        string? Method);

    private sealed record RazorpayRefundEntity(
        string? Id,
        [property: JsonPropertyName("payment_id")] string? PaymentId,
        long Amount,
        string? Currency);
}
