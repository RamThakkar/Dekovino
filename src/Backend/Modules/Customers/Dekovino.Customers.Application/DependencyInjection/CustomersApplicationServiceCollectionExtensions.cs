using Dekovino.Customers.Application.Auth;
using Dekovino.Customers.Application.Profiles;
using Dekovino.Customers.Contracts;
using Dekovino.Notifications.Contracts;
using FluentValidation;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;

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
        services.AddScoped<ICustomerDirectory, CustomerDirectory>();
        services.AddScoped<CustomerRequestService>();
        services.AddOptions<RequiredNoticeKinds>().Configure<IOptions<CustomersOptions>>((kinds, customers) =>
        {
            kinds.Add(customers.Value.FeedbackKind, $"{CustomersOptions.SectionName}:{nameof(CustomersOptions.FeedbackKind)}");
            kinds.Add(customers.Value.DataRequestKind, $"{CustomersOptions.SectionName}:{nameof(CustomersOptions.DataRequestKind)}");
        });
        return services;
    }
}
