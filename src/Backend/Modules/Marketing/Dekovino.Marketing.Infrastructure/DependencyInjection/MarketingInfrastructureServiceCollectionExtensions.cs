using Dekovino.BuildingBlocks.Auditing;
using Dekovino.BuildingBlocks.Persistence.EFCore.Configuration;
using Dekovino.BuildingBlocks.Persistence.EFCore.DependencyInjection;
using Dekovino.BuildingBlocks.Persistence.EFCore.HealthChecks;
using Dekovino.Marketing.Application;
using Dekovino.Marketing.Infrastructure.Persistence;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Dekovino.Marketing.Infrastructure.DependencyInjection;

public static class MarketingInfrastructureServiceCollectionExtensions
{
    /// <summary>Module name for <c>ConnectionStrings:Marketing</c> (falls back to <c>Default</c>).</summary>
    public const string ModuleName = "Marketing";

    public static IServiceCollection AddMarketingInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        ArgumentNullException.ThrowIfNull(configuration);
        var connectionString = configuration.GetModuleConnectionString(ModuleName);

        services.AddDbContext<MarketingDbContext>((sp, options) =>
        {
            options.UsePlatformSqlServer(connectionString, MarketingDbContext.Schema, configuration);
            options.AddInterceptors(sp.GetRequiredService<AuditSaveChangesInterceptor>());
        });

        services.AddModuleDbContext<MarketingDbContext>(configuration);
        services.AddScoped<IMarketingUnitOfWork, MarketingUnitOfWork>();
        services.AddHealthChecks().AddDbContextReadinessCheck<MarketingDbContext>();
        return services;
    }
}
