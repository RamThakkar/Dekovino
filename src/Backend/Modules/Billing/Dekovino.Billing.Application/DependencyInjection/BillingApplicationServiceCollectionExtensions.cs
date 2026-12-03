using Dekovino.Billing.Application.Packages;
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
        return services;
    }
}
