using System.ComponentModel.DataAnnotations;
using System.Diagnostics;
using System.Diagnostics.Metrics;
using System.Globalization;
using System.Security.Cryptography;
using System.Text;

namespace Dekovino.BuildingBlocks.Payments;

/// <summary>Payment settings, bound from <c>Payments</c>. Gateway keys and secrets come from the secret store.</summary>
public sealed class PaymentOptions
{
    public const string SectionName = "Payments";

    /// <summary>The gateway: <c>None</c> (payments off), <c>Razorpay</c>, or <c>Fake</c> (development and tests only).</summary>
    [Required]
    public string Provider { get; set; } = PaymentProviders.None;

    /// <summary>Methods offered at checkout (the client accepts card and UPI only; no cash on delivery).</summary>
    public List<PaymentMethod> AllowedMethods { get; set; } = [PaymentMethod.Card, PaymentMethod.Upi];

    /// <summary>How long a payment session stays open.</summary>
    [Range(1, 1440)]
    public int SessionMinutes { get; set; } = 30;

    /// <summary>Longest wait for a gateway call.</summary>
    [Range(1, 120)]
    public int TimeoutSeconds { get; set; } = 20;

    public FakeGatewayOptions Fake { get; set; } = new();

    public RazorpayOptions Razorpay { get; set; } = new();
}

/// <summary>
/// Razorpay account settings. Use the test-mode keys (rzp_test_...) until QA signs off. The key
/// secret and webhook secret come from the secret store.
/// </summary>
public sealed class RazorpayOptions
{
    public string BaseUrl { get; set; } = "https://api.razorpay.com/v1/";

    /// <summary>The public key id (rzp_test_... or rzp_live_...); the checkout needs it.</summary>
    public string KeyId { get; set; } = string.Empty;

    public string KeySecret { get; set; } = string.Empty;

    /// <summary>The secret set on the webhook in the Razorpay dashboard (signs X-Razorpay-Signature).</summary>
    public string WebhookSecret { get; set; } = string.Empty;

    /// <summary>The business name shown in the checkout.</summary>
    public string MerchantName { get; set; } = "Dekovino";
}

public sealed class FakeGatewayOptions
{
    /// <summary>Signs fake checkouts and webhooks (a development value; any random string).</summary>
    public string Secret { get; set; } = string.Empty;
}

public static class PaymentProviders
{
    /// <summary>No gateway: <see cref="IPaymentGateway"/> is not registered (payment features stay off).</summary>
    public const string None = "None";

    public const string Fake = "Fake";

    /// <summary>Razorpay (orders, checkout signature, webhooks, refunds).</summary>
    public const string Razorpay = "Razorpay";
}

/// <summary>Amount conversions: gateways work in minor units (paise), the platform in decimal rupees.</summary>
public static class MinorUnits
{
    public static long From(decimal amount, int decimals = 2) =>
        decimal.ToInt64(decimal.Round(amount * Pow10(decimals), 0, MidpointRounding.AwayFromZero));

    public static decimal To(long minor, int decimals = 2) => minor / Pow10(decimals);

    private static decimal Pow10(int decimals) => decimals switch
    {
        0 => 1m,
        2 => 100m,
        3 => 1000m,
        _ => (decimal)Math.Pow(10, decimals),
    };
}

/// <summary>HMAC-SHA256 signatures as gateways use them, compared in constant time.</summary>
public static class Signatures
{
    public static string HmacSha256Hex(string secret, string payload)
    {
        ArgumentNullException.ThrowIfNull(secret);
        ArgumentNullException.ThrowIfNull(payload);
        var hash = HMACSHA256.HashData(Encoding.UTF8.GetBytes(secret), Encoding.UTF8.GetBytes(payload));
        return Convert.ToHexStringLower(hash);
    }

    /// <summary>Whether <paramref name="signature"/> is the HMAC of <paramref name="payload"/> (constant-time).</summary>
    public static bool Matches(string secret, string payload, string? signature)
    {
        if (string.IsNullOrEmpty(signature))
        {
            return false;
        }

        var expected = Encoding.ASCII.GetBytes(HmacSha256Hex(secret, payload));
        var given = Encoding.ASCII.GetBytes(signature.Trim().ToLower(CultureInfo.InvariantCulture));
        return CryptographicOperations.FixedTimeEquals(expected, given);
    }
}

/// <summary>Traces and metrics of gateway calls (<c>dekovino.payments.calls</c>, by gateway, operation and outcome).</summary>
public static class PaymentsTelemetry
{
    public const string Name = "Dekovino.Payments";

    public static readonly ActivitySource Source = new(Name);

    private static readonly Meter Meter = new(Name);
    private static readonly Counter<long> Calls = Meter.CreateCounter<long>("dekovino.payments.calls");

    public static async Task<T> TraceAsync<T>(string gateway, string operation, Func<Task<T>> call)
    {
        ArgumentNullException.ThrowIfNull(call);
        using var activity = Source.StartActivity($"payment {operation}", ActivityKind.Client);
        activity?.SetTag("payment.gateway", gateway);
        var outcome = "ok";
        try
        {
            return await call().ConfigureAwait(false);
        }
        catch (Exception ex)
        {
            outcome = ex is PaymentGatewayException ? "rejected" : "error";
            activity?.SetStatus(ActivityStatusCode.Error, ex.Message);
            throw;
        }
        finally
        {
            Calls.Add(1, new TagList { { "gateway", gateway }, { "operation", operation }, { "outcome", outcome } });
        }
    }
}
