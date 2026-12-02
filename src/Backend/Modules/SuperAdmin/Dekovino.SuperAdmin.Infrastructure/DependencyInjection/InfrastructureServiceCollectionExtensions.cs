using Dekovino.BuildingBlocks.Persistence.EFCore.Configuration;
using Dekovino.BuildingBlocks.Persistence.EFCore.DependencyInjection;
using Dekovino.BuildingBlocks.Persistence.EFCore.HealthChecks;
using Dekovino.BuildingBlocks.Auditing;
using Dekovino.BuildingBlocks.Auditing.DependencyInjection;
using Dekovino.SuperAdmin.Infrastructure.Persistence;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Dekovino.SuperAdmin.Infrastructure.DependencyInjection;

/// <summary>
/// Registers the SuperAdmin infrastructure: the DbContext (SQL Server), the
/// generic repositories and the unit of work.
/// <para>
/// IMPORTANT: this does NOT run migrations. Schema is applied by the dedicated
/// migration process (see database/ and the migration job), never at API startup.
/// </para>
/// </summary>
public static class InfrastructureServiceCollectionExtensions
{
    public const string ConnectionStringName = "SuperAdminDb";

    public static IServiceCollection AddSuperAdminInfrastructure(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        ArgumentNullException.ThrowIfNull(configuration);

        var connectionString = configuration.GetRequiredConnectionString(ConnectionStringName);

        services.AddDbContext<SuperAdminDbContext>((sp, options) =>
        {
            options.UsePlatformSqlServer(connectionString, SuperAdminDbContext.Schema, configuration);

            // Audit interceptor: writes AuditEntry rows in the same transaction as
            // the business change. Resolved from the scoped provider so it sees the
            // current user / correlation id.
            options.AddInterceptors(sp.GetRequiredService<AuditSaveChangesInterceptor>());
        });

        services.AddUnitOfWork<SuperAdminDbContext>();
        services.AddGenericRepositories();

        // Retention service bound to the context that owns the audit table.
        services.AddAuditRetention<SuperAdminDbContext>();

        services.AddHealthChecks().AddDbContextReadinessCheck<SuperAdminDbContext>();

        return services;
    }
}
