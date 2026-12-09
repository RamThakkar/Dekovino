using Dekovino.Engagement.Api.Endpoints;
using Dekovino.Engagement.Application.DependencyInjection;
using Dekovino.Engagement.Infrastructure.DependencyInjection;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Dekovino.Engagement.Api;

/// <summary>Entry point of the Engagement module (custom designs, enquiries) for the API host.</summary>
public static class EngagementModule
{
    public static IServiceCollection AddEngagementModule(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddEngagementApplication(configuration);
        services.AddEngagementInfrastructure(configuration);
        return services;
    }

    public static IEndpointRouteBuilder MapEngagementModule(this IEndpointRouteBuilder app)
    {
        app.MapDesignRequestEndpoints();
        app.MapEnquiryEndpoints();
        app.MapEngagementClientPortalEndpoints();
        app.MapDesignerPortalEndpoints();
        app.MapSceneLibraryEndpoints();
        app.MapEngagementCustomerPortalEndpoints();
        return app;
    }
}
