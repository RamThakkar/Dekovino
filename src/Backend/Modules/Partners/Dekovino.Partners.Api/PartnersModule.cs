using Dekovino.Partners.Api.Endpoints;
using Dekovino.Partners.Application.DependencyInjection;
using Dekovino.Partners.Infrastructure.DependencyInjection;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Dekovino.Partners.Api;

/// <summary>Entry point of the Partners module (clients and dealers) for the API host.</summary>
public static class PartnersModule
{
    public static IServiceCollection AddPartnersModule(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddPartnersApplication(configuration);
        services.AddPartnersInfrastructure(configuration);
        return services;
    }

    public static IEndpointRouteBuilder MapPartnersModule(this IEndpointRouteBuilder app)
    {
        app.MapClientEndpoints();
        app.MapDealerEndpoints();
        app.MapPartnersClientPortalEndpoints();
        app.MapPartnersDealerPortalEndpoints();
        return app;
    }
}
