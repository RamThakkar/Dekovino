using Dekovino.BuildingBlocks.Payments.Providers;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;

namespace Dekovino.BuildingBlocks.Payments.DependencyInjection;

/// <summary>
/// Registers the configured <see cref="IPaymentGateway"/> (<c>Payments:Provider</c>). A real
/// gateway (Razorpay, Cashfree, ...) is one class implementing <see cref="IPaymentGateway"/>
/// plus one case here; callers don't change.
/// </summary>
public static class PaymentsServiceCollectionExtensions
{
    public static IServiceCollection AddPlatformPayments(this IServiceCollection services, IConfiguration configuration)
    {
        ArgumentNullException.ThrowIfNull(configuration);

        services.AddOptions<PaymentOptions>()
            .Bind(configuration.GetSection(PaymentOptions.SectionName))
            .ValidateDataAnnotations()
            .Validate(o => o.AllowedMethods.Count > 0, "Payments:AllowedMethods needs at least one method.")
            .Validate(o => !string.Equals(o.Provider, PaymentProviders.Fake, StringComparison.OrdinalIgnoreCase) || !string.IsNullOrWhiteSpace(o.Fake.Secret),
                "Payments:Fake:Secret is required for the Fake gateway.")
            .Validate(o => !string.Equals(o.Provider, PaymentProviders.Razorpay, StringComparison.OrdinalIgnoreCase)
                    || (!string.IsNullOrWhiteSpace(o.Razorpay.KeyId) && !string.IsNullOrWhiteSpace(o.Razorpay.KeySecret)
                        && !string.IsNullOrWhiteSpace(o.Razorpay.WebhookSecret) && Uri.TryCreate(o.Razorpay.BaseUrl, UriKind.Absolute, out _)),
                "Payments:Razorpay:KeyId, KeySecret, WebhookSecret and an absolute BaseUrl are required for the Razorpay gateway.")
            .ValidateOnStart();

        var provider = configuration[$"{PaymentOptions.SectionName}:{nameof(PaymentOptions.Provider)}"] ?? PaymentProviders.None;
        if (string.Equals(provider, PaymentProviders.None, StringComparison.OrdinalIgnoreCase))
        {
            return services;
        }

        if (string.Equals(provider, PaymentProviders.Fake, StringComparison.OrdinalIgnoreCase))
        {
            services.AddSingleton<FakePaymentGateway>();
            services.AddSingleton<IPaymentGateway>(sp => sp.GetRequiredService<FakePaymentGateway>());
            return services;
        }

        if (string.Equals(provider, PaymentProviders.Razorpay, StringComparison.OrdinalIgnoreCase))
        {
            var timeout = int.TryParse(configuration[$"{PaymentOptions.SectionName}:{nameof(PaymentOptions.TimeoutSeconds)}"], out var seconds) ? seconds : 20;
            services.AddHttpClient<RazorpayGateway>(RazorpayGateway.HttpClientName, c => c.Timeout = TimeSpan.FromSeconds(Math.Clamp(timeout, 1, 120)));
            services.AddTransient<IPaymentGateway>(sp => sp.GetRequiredService<RazorpayGateway>());
            return services;
        }

        throw new InvalidOperationException(
            $"Payments:Provider '{provider}' is not supported. Supported: {PaymentProviders.None}, {PaymentProviders.Razorpay}, {PaymentProviders.Fake}.");
    }
}
