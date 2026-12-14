using Dekovino.Ordering.Api.Endpoints;
using Dekovino.Ordering.Application.DependencyInjection;
using Dekovino.Ordering.Infrastructure.DependencyInjection;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Dekovino.Ordering.Api;

/// <summary>Entry point of the Ordering module (order console, billing queue) for the API host.</summary>
public static class OrderingModule
{
    public static IServiceCollection AddOrderingModule(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddOrderingApplication(configuration);
        services.AddOrderingInfrastructure(configuration);
        services.AddHostedService<ConfirmationExpiryBackgroundService>();
        return services;
    }

    public static IEndpointRouteBuilder MapOrderingModule(this IEndpointRouteBuilder app)
    {
        app.MapOrderEndpoints();
        app.MapOrderingClientPortalEndpoints();
        app.MapOrderingDealerPortalEndpoints();
        app.MapOrderingCustomerPortalEndpoints();
        return app;
    }
}
