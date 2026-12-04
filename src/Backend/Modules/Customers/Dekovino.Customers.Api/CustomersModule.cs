using Dekovino.Customers.Api.Endpoints;
using Dekovino.Customers.Application.DependencyInjection;
using Dekovino.Customers.Infrastructure.DependencyInjection;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Dekovino.Customers.Api;

/// <summary>Entry point of the Customers module (customer sign-in, account details, addresses, wishlist) for the API host.</summary>
public static class CustomersModule
{
    public static IServiceCollection AddCustomersModule(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddCustomersApplication(configuration);
        services.AddCustomersInfrastructure(configuration);
        return services;
    }

    public static IEndpointRouteBuilder MapCustomersModule(this IEndpointRouteBuilder app)
    {
        app.MapCustomerAuthEndpoints();
        app.MapCustomerAccountEndpoints();
        return app;
    }
}
