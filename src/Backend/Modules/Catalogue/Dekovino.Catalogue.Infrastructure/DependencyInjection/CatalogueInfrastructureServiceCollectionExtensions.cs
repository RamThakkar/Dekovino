using Dekovino.BuildingBlocks.Auditing;
using Dekovino.BuildingBlocks.Persistence.EFCore.Configuration;
using Dekovino.BuildingBlocks.Persistence.EFCore.DependencyInjection;
using Dekovino.BuildingBlocks.Persistence.EFCore.HealthChecks;
using Dekovino.Catalogue.Application;
using Dekovino.Catalogue.Infrastructure.Persistence;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Dekovino.Catalogue.Infrastructure.DependencyInjection;

public static class CatalogueInfrastructureServiceCollectionExtensions
{
    /// <summary>Module name for <c>ConnectionStrings:Catalogue</c> (falls back to <c>Default</c>).</summary>
    public const string ModuleName = "Catalogue";

    public static IServiceCollection AddCatalogueInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        ArgumentNullException.ThrowIfNull(configuration);
        var connectionString = configuration.GetModuleConnectionString(ModuleName);

        services.AddDbContext<CatalogueDbContext>((sp, options) =>
        {
            options.UsePlatformSqlServer(connectionString, CatalogueDbContext.Schema, configuration);
            options.AddInterceptors(sp.GetRequiredService<AuditSaveChangesInterceptor>());
        });

        services.AddModuleDbContext<CatalogueDbContext>(configuration);
        services.AddScoped<ICatalogueUnitOfWork, CatalogueUnitOfWork>();
        services.AddHealthChecks().AddDbContextReadinessCheck<CatalogueDbContext>();
        return services;
    }
}
