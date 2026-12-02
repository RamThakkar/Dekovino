using Dekovino.BuildingBlocks.Persistence.EFCore.DependencyInjection;
using Dekovino.BuildingBlocks.Auditing;
using Dekovino.BuildingBlocks.Auditing.DependencyInjection;
using Dekovino.BuildingBlocks.Persistence.EFCore.DependencyInjection;
using Dekovino.SuperAdmin.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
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

        var connectionString = configuration.GetConnectionString(ConnectionStringName)
            ?? throw new InvalidOperationException(
                $"Connection string '{ConnectionStringName}' is not configured.");

        services.AddDbContext<SuperAdminDbContext>((sp, options) =>
        {
            options.UseSqlServer(connectionString, sql =>
            {
                sql.MigrationsHistoryTable("__EFMigrationsHistory", SuperAdminDbContext.Schema);
                // Resiliency for RDS/SQL Server transient faults.
                sql.EnableRetryOnFailure(
                    maxRetryCount: 5,
                    maxRetryDelay: TimeSpan.FromSeconds(10),
                    errorNumbersToAdd: null);
                sql.CommandTimeout(30);
            });

            // Audit interceptor: writes AuditEntry rows in the same transaction as
            // the business change. Resolved from the scoped provider so it sees the
            // current user / correlation id.
            options.AddInterceptors(sp.GetRequiredService<AuditSaveChangesInterceptor>());
        });

        services.AddUnitOfWork<SuperAdminDbContext>();
        services.AddGenericRepositories();

        // Retention service bound to the context that owns the audit table.
        services.AddAuditRetention<SuperAdminDbContext>();

        return services;
    }
}
