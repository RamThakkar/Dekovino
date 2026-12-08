using Dekovino.BuildingBlocks.Identity.Persistence;
using Dekovino.BuildingBlocks.Persistence.EFCore.Modules;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql;

namespace Dekovino.Api.Database;

/// <summary>
/// The deployment's migration step: <c>dotnet Dekovino.Api.dll migrate</c> (on AWS, a one-off
/// ECS task from the API task definition with the command <c>migrate</c>; see
/// docs/guides/aws-deployment.md). It applies every module's EF Core migrations and Identity's,
/// creates the Hangfire database when <c>ConnectionStrings:HangfireDb</c> is set, then exits.
/// Safe to run on every deploy: applied migrations are skipped.
/// </summary>
public static class DatabaseMigrator
{
    public const string Command = "migrate";

    public static bool IsMigrateCommand(string[] args) =>
        args.Any(a => string.Equals(a, Command, StringComparison.OrdinalIgnoreCase));

    public static async Task MigrateDatabaseAsync(this WebApplication app, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(app);
        var logger = app.Services.GetRequiredService<ILoggerFactory>().CreateLogger("Dekovino.DatabaseMigrator");

        await EnsureDatabaseAsync(app.Configuration.GetConnectionString("Default"), logger, cancellationToken).ConfigureAwait(false);
        await EnsureDatabaseAsync(app.Configuration.GetConnectionString("HangfireDb"), logger, cancellationToken).ConfigureAwait(false);

        using var scope = app.Services.CreateScope();
        var registry = scope.ServiceProvider.GetRequiredService<DbContextRegistry>();
        var contexts = registry.ContextTypes.Select(type => (DbContext)scope.ServiceProvider.GetRequiredService(type))
            .Append(scope.ServiceProvider.GetRequiredService<PlatformIdentityDbContext>());
        foreach (var db in contexts)
        {
            await EnsureHistoryTableAsync(db, cancellationToken).ConfigureAwait(false);
            var pending = (await db.Database.GetPendingMigrationsAsync(cancellationToken).ConfigureAwait(false)).ToList();
            await db.Database.MigrateAsync(cancellationToken).ConfigureAwait(false);
            logger.LogInformation("{Context}: {Count} migration(s) applied.", db.GetType().Name, pending.Count);
        }

        logger.LogInformation("The database is up to date.");
    }

    /// <summary>
    /// Creates the context's schema and migrations history table first. Npgsql reads the history
    /// table without checking that it exists and swallows the "does not exist" error, but EF has
    /// already logged that error as a failure; creating the table up front keeps the log clean.
    /// </summary>
    internal static Task<bool> EnsureHistoryTableAsync(DbContext db, CancellationToken cancellationToken = default) =>
        db.GetService<IHistoryRepository>().CreateIfNotExistsAsync(cancellationToken);

    /// <summary>Creates the database a connection string names, when it doesn't exist yet.</summary>
    private static async Task EnsureDatabaseAsync(string? connectionString, ILogger logger, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(connectionString))
        {
            return;
        }

        var target = new NpgsqlConnectionStringBuilder(connectionString);
        var name = target.Database;
        if (string.IsNullOrWhiteSpace(name))
        {
            return;
        }

        // Connect to the server's maintenance database to create the target one.
        var admin = new NpgsqlConnectionStringBuilder(connectionString) { Database = "postgres", Pooling = false };
        var connection = new NpgsqlConnection(admin.ConnectionString);
        await using (connection.ConfigureAwait(false))
        {
            await connection.OpenAsync(cancellationToken).ConfigureAwait(false);
            var exists = connection.CreateCommand();
            await using (exists.ConfigureAwait(false))
            {
                exists.CommandText = "SELECT 1 FROM pg_database WHERE datname = @name";
                exists.Parameters.AddWithValue("name", name);
                if (await exists.ExecuteScalarAsync(cancellationToken).ConfigureAwait(false) is not null)
                {
                    logger.LogInformation("Database {Database} is ready.", name);
                    return;
                }
            }

            // CREATE DATABASE takes no parameters: the name is quoted as one identifier.
            var create = connection.CreateCommand();
            await using (create.ConfigureAwait(false))
            {
#pragma warning disable CA2100 // The name comes from configuration and is quoted as an identifier.
                create.CommandText = $"CREATE DATABASE \"{name.Replace("\"", "\"\"", StringComparison.Ordinal)}\"";
#pragma warning restore CA2100
                await create.ExecuteNonQueryAsync(cancellationToken).ConfigureAwait(false);
            }
        }

        logger.LogInformation("Database {Database} is ready.", name);
    }
}
