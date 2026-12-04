using Dekovino.Access.Api.Endpoints;
using Dekovino.Access.Application.DependencyInjection;
using Dekovino.Access.Infrastructure.DependencyInjection;
using Dekovino.BuildingBlocks.Identity.DependencyInjection;
using FluentValidation;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Dekovino.Access.Api;

/// <summary>
/// Composition entry point for the Access module: sign-in, raw access management,
/// User Management, Designer access and Dashboard access.
/// </summary>
public static class AccessModule
{
    public static IServiceCollection AddAccessModule(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        services.AddPlatformIdentity(configuration);
        services.AddAccessApplication(configuration);
        services.AddAccessInfrastructure(configuration);
        services.AddValidatorsFromAssembly(typeof(AccessModule).Assembly, ServiceLifetime.Scoped);
        return services;
    }

    public static IEndpointRouteBuilder MapAccessModule(this IEndpointRouteBuilder app)
    {
        app.MapAuthEndpoints();
        app.MapAccessManagementEndpoints();
        app.MapUserManagementEndpoints();
        app.MapDesignerAccessEndpoints();
        app.MapDashboardAccessEndpoints();
        return app;
    }
}
