using Dekovino.Access.Api.Endpoints;
using Dekovino.Access.Api.Services;
using Dekovino.BuildingBlocks.Identity.DependencyInjection;
using FluentValidation;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Dekovino.Access.Api;

/// <summary>
/// Composition entry point for the Access module (auth + access management).
/// Registers the Identity building block and maps both endpoint groups.
/// </summary>
public static class AccessModule
{
    public static IServiceCollection AddAccessModule(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        services.AddPlatformIdentity(configuration);
        services.AddScoped<AccessGrantGuard>();
        services.AddValidatorsFromAssembly(typeof(AccessModule).Assembly, ServiceLifetime.Scoped);
        return services;
    }

    public static IEndpointRouteBuilder MapAccessModule(this IEndpointRouteBuilder app)
    {
        app.MapAuthEndpoints();
        app.MapAccessManagementEndpoints();
        return app;
    }
}
