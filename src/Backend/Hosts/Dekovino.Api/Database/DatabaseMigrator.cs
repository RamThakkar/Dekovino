using Dekovino.BuildingBlocks.Identity.Persistence;
using Dekovino.BuildingBlocks.Persistence.EFCore.Modules;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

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

        await EnsureDatabaseAsync(app.Configuration.GetConnectionString("HangfireDb"), logger, cancellationToken).ConfigureAwait(false);

        using var scope = app.Services.CreateScope();
        var registry = scope.ServiceProvider.GetRequiredService<DbContextRegistry>();
        var contexts = registry.ContextTypes.Select(type => (DbContext)scope.ServiceProvider.GetRequiredService(type))
            .Append(scope.ServiceProvider.GetRequiredService<PlatformIdentityDbContext>());
        foreach (var db in contexts)
        {
            var pending = (await db.Database.GetPendingMigrationsAsync(cancellationToken).ConfigureAwait(false)).ToList();
            await db.Database.MigrateAsync(cancellationToken).ConfigureAwait(false);
            logger.LogInformation("{Context}: {Count} migration(s) applied.", db.GetType().Name, pending.Count);
        }

        logger.LogInformation("The database is up to date.");
    }

    /// <summary>Creates the database a connection string names, when it doesn't exist yet.</summary>
    private static async Task EnsureDatabaseAsync(string? connectionString, ILogger logger, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(connectionString))
        {
            return;
        }

        var target = new SqlConnectionStringBuilder(connectionString);
        var name = target.InitialCatalog;
        if (string.IsNullOrWhiteSpace(name))
        {
            return;
        }

        var master = new SqlConnectionStringBuilder(connectionString) { InitialCatalog = "master" };
        var connection = new SqlConnection(master.ConnectionString);
        await using (connection.ConfigureAwait(false))
        {
            await connection.OpenAsync(cancellationToken).ConfigureAwait(false);
            var command = connection.CreateCommand();
            await using (command.ConfigureAwait(false))
            {
                // QUOTENAME keeps the name a single identifier; the name itself is a parameter.
                command.CommandText = "IF DB_ID(@name) IS NULL BEGIN DECLARE @sql nvarchar(400) = N'CREATE DATABASE ' + QUOTENAME(@name); EXEC (@sql); END";
                command.Parameters.AddWithValue("@name", name);
                await command.ExecuteNonQueryAsync(cancellationToken).ConfigureAwait(false);
            }
        }

        logger.LogInformation("Database {Database} is ready.", name);
    }
}
