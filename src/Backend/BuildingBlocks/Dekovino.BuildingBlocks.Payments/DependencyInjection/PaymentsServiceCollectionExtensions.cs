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

        throw new InvalidOperationException(
            $"Payments:Provider '{provider}' is not supported. Supported: {PaymentProviders.None}, {PaymentProviders.Fake}.");
    }
}
