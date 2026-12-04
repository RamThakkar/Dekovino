using Dekovino.BuildingBlocks.Persistence.EFCore.Configuration;
using Dekovino.BuildingBlocks.Persistence.EFCore.DependencyInjection;
using Dekovino.BuildingBlocks.Persistence.EFCore.HealthChecks;
using Dekovino.BuildingBlocks.Auditing;
using Dekovino.BuildingBlocks.Auditing.DependencyInjection;
using Dekovino.Serviceability.Application;
using Dekovino.Serviceability.Infrastructure.Persistence;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Dekovino.Serviceability.Infrastructure.DependencyInjection;

/// <summary>
/// Registers the Serviceability infrastructure: the DbContext (SQL Server), the
/// generic repositories and the unit of work.
/// <para>
/// IMPORTANT: this does NOT run migrations. Schema is applied by the dedicated
/// migration process (see database/ and the migration job), never at API startup.
/// </para>
/// </summary>
public static class InfrastructureServiceCollectionExtensions
{
    /// <summary>Module name for <c>ConnectionStrings:Serviceability</c> (falls back to <c>Default</c>).</summary>
    public const string ModuleName = "Serviceability";

    public static IServiceCollection AddServiceabilityInfrastructure(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        ArgumentNullException.ThrowIfNull(configuration);

        var connectionString = configuration.GetModuleConnectionString(ModuleName);

        services.AddDbContext<ServiceabilityDbContext>((sp, options) =>
        {
            options.UsePlatformSqlServer(connectionString, ServiceabilityDbContext.Schema, configuration);

            // Audit interceptor: writes AuditEntry rows in the same transaction as
            // the business change. Resolved from the scoped provider so it sees the
            // current user / correlation id.
            options.AddInterceptors(sp.GetRequiredService<AuditSaveChangesInterceptor>());
        });

        services.AddModuleDbContext<ServiceabilityDbContext>(configuration);
        services.AddScoped<IServiceabilityUnitOfWork, ServiceabilityUnitOfWork>();

        // Retention service bound to the context that owns the audit table.
        services.AddAuditRetention<ServiceabilityDbContext>();

        services.AddHealthChecks().AddDbContextReadinessCheck<ServiceabilityDbContext>();

        return services;
    }
}
