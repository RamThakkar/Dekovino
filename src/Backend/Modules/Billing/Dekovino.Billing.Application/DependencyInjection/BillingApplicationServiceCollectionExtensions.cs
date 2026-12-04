using Dekovino.Billing.Application.Packages;
using Dekovino.Billing.Application.Payments;
using Dekovino.Billing.Contracts;
using FluentValidation;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Dekovino.Billing.Application.DependencyInjection;

public static class BillingApplicationServiceCollectionExtensions
{
    public static IServiceCollection AddBillingApplication(this IServiceCollection services, IConfiguration configuration)
    {
        ArgumentNullException.ThrowIfNull(configuration);
        services.AddOptions<BillingOptions>()
            .Bind(configuration.GetSection(BillingOptions.SectionName))
            .Configure(o => o.Currency = configuration["Platform:Currency"] ?? o.Currency)
            .ValidateDataAnnotations()
            .ValidateOnStart();
        services.AddValidatorsFromAssemblyContaining<PackageService>(ServiceLifetime.Scoped, includeInternalTypes: true);
        services.AddScoped<PackageService>();
        services.AddScoped<PaymentService>();
        services.AddScoped<IPayments>(sp => sp.GetRequiredService<PaymentService>());
        services.AddScoped<PackagePurchaseService>();
        services.AddScoped<IPackageEntitlements>(sp => sp.GetRequiredService<PackagePurchaseService>());
        services.AddScoped<IPaymentTarget, PackagePaymentTarget>();
        return services;
    }
}
