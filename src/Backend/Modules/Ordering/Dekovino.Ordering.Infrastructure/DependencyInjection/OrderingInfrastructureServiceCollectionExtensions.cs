using Dekovino.BuildingBlocks.Auditing;
using Dekovino.BuildingBlocks.Persistence.EFCore.Configuration;
using Dekovino.BuildingBlocks.Persistence.EFCore.DependencyInjection;
using Dekovino.BuildingBlocks.Persistence.EFCore.HealthChecks;
using Dekovino.Ordering.Application;
using Dekovino.Ordering.Infrastructure.Persistence;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Dekovino.Ordering.Infrastructure.DependencyInjection;

public static class OrderingInfrastructureServiceCollectionExtensions
{
    /// <summary>Module name for <c>ConnectionStrings:Ordering</c> (falls back to <c>Default</c>).</summary>
    public const string ModuleName = "Ordering";

    public static IServiceCollection AddOrderingInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        ArgumentNullException.ThrowIfNull(configuration);
        var connectionString = configuration.GetModuleConnectionString(ModuleName);

        services.AddDbContext<OrderingDbContext>((sp, options) =>
        {
            options.UsePlatformSqlServer(connectionString, OrderingDbContext.Schema, configuration);
            options.AddInterceptors(sp.GetRequiredService<AuditSaveChangesInterceptor>());
        });

        services.AddModuleDbContext<OrderingDbContext>(configuration);
        services.AddScoped<IOrderingUnitOfWork, OrderingUnitOfWork>();
        services.AddHealthChecks().AddDbContextReadinessCheck<OrderingDbContext>();
        return services;
    }
}
