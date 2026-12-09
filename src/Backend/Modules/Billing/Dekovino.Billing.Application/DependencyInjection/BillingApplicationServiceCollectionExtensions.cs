using Dekovino.Billing.Application.Invoices;
using Dekovino.Billing.Application.Packages;
using Dekovino.Billing.Application.Payments;
using Dekovino.Billing.Contracts;
using Dekovino.Notifications.Contracts;
using FluentValidation;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;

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
        services.AddOptions<InvoiceOptions>()
            .Bind(configuration.GetSection(InvoiceOptions.SectionName))
            .ValidateOnStart();
        services.AddSingleton<IValidateOptions<InvoiceOptions>, InvoiceOptionsValidator>();
        services.AddOptions<RequiredNoticeKinds>().Configure<IOptions<InvoiceOptions>>((kinds, invoices) =>
        {
            if (invoices.Value.Enabled)
            {
                kinds.Add(invoices.Value.IssuedKind, $"{InvoiceOptions.SectionName}:{nameof(InvoiceOptions.IssuedKind)}");
            }
        });
        services.AddScoped<InvoiceService>();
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
