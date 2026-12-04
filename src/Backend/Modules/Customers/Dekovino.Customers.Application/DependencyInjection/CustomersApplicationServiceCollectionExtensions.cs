using Dekovino.Customers.Application.Auth;
using Dekovino.Customers.Application.Profiles;
using FluentValidation;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Dekovino.Customers.Application.DependencyInjection;

public static class CustomersApplicationServiceCollectionExtensions
{
    public static IServiceCollection AddCustomersApplication(this IServiceCollection services, IConfiguration configuration)
    {
        ArgumentNullException.ThrowIfNull(configuration);
        services.AddOptions<CustomersOptions>()
            .Bind(configuration.GetSection(CustomersOptions.SectionName))
            .ValidateDataAnnotations()
            .ValidateOnStart();
        services.AddValidatorsFromAssemblyContaining<CustomerAuthService>(ServiceLifetime.Scoped, includeInternalTypes: true);
        services.AddScoped<CustomerAuthService>();
        services.AddScoped<CustomerProfileService>();
        return services;
    }
}
