using Dekovino.Serviceability.Api.Endpoints;
using Dekovino.Serviceability.Application.DependencyInjection;
using Dekovino.Serviceability.Infrastructure.DependencyInjection;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Dekovino.Serviceability.Api;

/// <summary>
/// Composition entry point for the Serviceability module. The host (Product.Api)
/// calls <see cref="AddServiceabilityModule"/> during service registration and
/// <see cref="MapServiceabilityModule"/> during endpoint mapping. This keeps the host
/// agnostic of the module's internals.
/// </summary>
public static class ServiceabilityModule
{
    public static IServiceCollection AddServiceabilityModule(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        services.AddServiceabilityApplication();
        services.AddServiceabilityInfrastructure(configuration);
        return services;
    }

    public static IEndpointRouteBuilder MapServiceabilityModule(this IEndpointRouteBuilder app)
    {
        app.MapPincodeEndpoints();
        app.MapStorePincodeEndpoints();
        return app;
    }
}
