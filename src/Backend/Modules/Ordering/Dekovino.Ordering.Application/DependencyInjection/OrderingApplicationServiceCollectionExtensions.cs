using Dekovino.Ordering.Application.Orders;
using FluentValidation;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Dekovino.Ordering.Application.DependencyInjection;

public static class OrderingApplicationServiceCollectionExtensions
{
    public static IServiceCollection AddOrderingApplication(this IServiceCollection services, IConfiguration configuration)
    {
        ArgumentNullException.ThrowIfNull(configuration);
        services.AddOptions<OrderingOptions>()
            .Bind(configuration.GetSection(OrderingOptions.SectionName))
            .Configure(o => o.Currency = configuration["Platform:Currency"] ?? o.Currency)
            .ValidateDataAnnotations()
            .ValidateOnStart();
        services.AddValidatorsFromAssemblyContaining<OrderService>(ServiceLifetime.Scoped, includeInternalTypes: true);
        services.AddScoped<OrderService>();
        services.AddScoped<Dekovino.BuildingBlocks.Abstractions.Overview.IOverviewProvider, OrderingOverviewProvider>();
        return services;
    }
}
