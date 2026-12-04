using Dekovino.Catalogue.Api.Endpoints;
using Dekovino.Catalogue.Application.DependencyInjection;
using Dekovino.Catalogue.Infrastructure.DependencyInjection;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Dekovino.Catalogue.Api;

/// <summary>Entry point of the Catalogue module (categories and brands so far) for the API host.</summary>
public static class CatalogueModule
{
    public static IServiceCollection AddCatalogueModule(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddCatalogueApplication(configuration);
        services.AddCatalogueInfrastructure(configuration);
        return services;
    }

    public static IEndpointRouteBuilder MapCatalogueModule(this IEndpointRouteBuilder app)
    {
        app.MapCategoryEndpoints();
        app.MapBrandEndpoints();
        return app;
    }
}
