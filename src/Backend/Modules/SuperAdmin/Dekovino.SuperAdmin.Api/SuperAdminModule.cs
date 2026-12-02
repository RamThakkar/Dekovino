using Dekovino.SuperAdmin.Api.Endpoints;
using Dekovino.SuperAdmin.Application.DependencyInjection;
using Dekovino.SuperAdmin.Infrastructure.DependencyInjection;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Dekovino.SuperAdmin.Api;

/// <summary>
/// Composition entry point for the Super Admin module. The host (Product.Api)
/// calls <see cref="AddSuperAdminModule"/> during service registration and
/// <see cref="MapSuperAdminModule"/> during endpoint mapping. This keeps the host
/// agnostic of the module's internals.
/// </summary>
public static class SuperAdminModule
{
    public static IServiceCollection AddSuperAdminModule(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        services.AddSuperAdminApplication();
        services.AddSuperAdminInfrastructure(configuration);
        return services;
    }

    public static IEndpointRouteBuilder MapSuperAdminModule(this IEndpointRouteBuilder app)
    {
        app.MapPincodeEndpoints();
        return app;
    }
}
