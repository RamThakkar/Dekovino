using Dekovino.BuildingBlocks.Abstractions.Privacy;
using Dekovino.BuildingBlocks.Auditing;
using Dekovino.BuildingBlocks.Persistence.EFCore.Configuration;
using Dekovino.BuildingBlocks.Persistence.EFCore.DependencyInjection;
using Dekovino.BuildingBlocks.Persistence.EFCore.HealthChecks;
using Dekovino.Engagement.Application;
using Dekovino.Engagement.Infrastructure.Persistence;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Dekovino.Engagement.Infrastructure.DependencyInjection;

public static class EngagementInfrastructureServiceCollectionExtensions
{
    /// <summary>Module name for <c>ConnectionStrings:Engagement</c> (falls back to <c>Default</c>).</summary>
    public const string ModuleName = "Engagement";

    public static IServiceCollection AddEngagementInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        ArgumentNullException.ThrowIfNull(configuration);
        var connectionString = configuration.GetModuleConnectionString(ModuleName);
        services.AddDbContext<EngagementDbContext>((sp, options) =>
        {
            options.UsePlatformPostgres(connectionString, EngagementDbContext.Schema, configuration);
            options.AddInterceptors(sp.GetRequiredService<AuditSaveChangesInterceptor>());
        });
        services.AddModuleDbContext<EngagementDbContext>(configuration);
        services.AddScoped<IPersonalDataSource, Privacy.EngagementPersonalData>();
        services.AddScoped<IEngagementUnitOfWork, EngagementUnitOfWork>();
        services.AddHealthChecks().AddDbContextReadinessCheck<EngagementDbContext>();
        return services;
    }
}
