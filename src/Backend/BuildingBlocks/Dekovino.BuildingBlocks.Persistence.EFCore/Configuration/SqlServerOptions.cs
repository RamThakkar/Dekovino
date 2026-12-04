using System.ComponentModel.DataAnnotations;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;

namespace Dekovino.BuildingBlocks.Persistence.EFCore.Configuration;

/// <summary>
/// SQL Server resilience settings shared by every module DbContext, bound from
/// <c>Database:SqlServer</c>. Defaults suit RDS; tune per environment in configuration.
/// </summary>
public sealed class SqlServerOptions
{
    public const string SectionName = "Database:SqlServer";

    /// <summary>Retries for transient faults (failover, throttling). 0 disables retries.</summary>
    [Range(0, 20)]
    public int MaxRetryCount { get; set; } = 5;

    /// <summary>Upper bound for the back-off between retries.</summary>
    [Range(1, 120)]
    public int MaxRetryDelaySeconds { get; set; } = 10;

    /// <summary>Command timeout for every query.</summary>
    [Range(1, 600)]
    public int CommandTimeoutSeconds { get; set; } = 30;
}

public static class SqlServerDbContextOptionsExtensions
{
    /// <summary>
    /// Configures SQL Server with the platform settings: retry on transient faults,
    /// command timeout and a per-schema migrations history table.
    /// </summary>
    public static DbContextOptionsBuilder UsePlatformSqlServer(
        this DbContextOptionsBuilder options,
        string connectionString,
        string schema,
        IConfiguration configuration)
    {
        ArgumentNullException.ThrowIfNull(options);
        ArgumentException.ThrowIfNullOrWhiteSpace(connectionString);
        ArgumentException.ThrowIfNullOrWhiteSpace(schema);
        ArgumentNullException.ThrowIfNull(configuration);

        var settings = configuration.GetSection(SqlServerOptions.SectionName).Get<SqlServerOptions>() ?? new SqlServerOptions();

        return options.UseSqlServer(connectionString, sql =>
        {
            sql.MigrationsHistoryTable("__EFMigrationsHistory", schema);

            // Aggregates with several collections (dealer brands and pincodes, brand
            // categories) load them in separate queries instead of one row explosion.
            // Paged specifications order by a unique key, so pages stay consistent.
            sql.UseQuerySplittingBehavior(QuerySplittingBehavior.SplitQuery);
            if (settings.MaxRetryCount > 0)
            {
                sql.EnableRetryOnFailure(
                    maxRetryCount: settings.MaxRetryCount,
                    maxRetryDelay: TimeSpan.FromSeconds(settings.MaxRetryDelaySeconds),
                    errorNumbersToAdd: null);
            }

            sql.CommandTimeout(settings.CommandTimeoutSeconds);
        });
    }

    /// <summary>Connection string used by every module that has no entry of its own.</summary>
    public const string DefaultConnectionStringName = "Default";

    /// <summary>
    /// The connection string for <paramref name="module"/>: <c>ConnectionStrings:&lt;module&gt;</c>
    /// when set (a module moved to its own database), otherwise <c>ConnectionStrings:Default</c>.
    /// </summary>
    public static string GetModuleConnectionString(this IConfiguration configuration, string module)
    {
        ArgumentNullException.ThrowIfNull(configuration);
        ArgumentException.ThrowIfNullOrWhiteSpace(module);

        var own = configuration.GetConnectionString(module);
        return string.IsNullOrWhiteSpace(own)
            ? configuration.GetRequiredConnectionString(DefaultConnectionStringName)
            : own;
    }

    /// <summary>
    /// Reads a required connection string, failing at startup with a clear message when it is missing.
    /// </summary>
    public static string GetRequiredConnectionString(this IConfiguration configuration, string name)
    {
        ArgumentNullException.ThrowIfNull(configuration);
        var value = configuration.GetConnectionString(name);
        return string.IsNullOrWhiteSpace(value)
            ? throw new InvalidOperationException($"Connection string '{name}' is not configured.")
            : value;
    }
}
