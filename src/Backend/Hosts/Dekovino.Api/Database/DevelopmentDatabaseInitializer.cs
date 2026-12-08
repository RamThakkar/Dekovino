using Dekovino.BuildingBlocks.Identity.Persistence;
using Dekovino.BuildingBlocks.Persistence.EFCore.Modules;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Storage;

namespace Dekovino.Api.Database;

/// <summary>
/// Database bootstrap so the API runs on nothing but an empty PostgreSQL server: a contributor's
/// machine (Development) and the single-machine LocalStaging server. Enabled only when
/// <c>Database:AutoInitialize</c> is true, and never in Production (see <see cref="Program"/>).
/// <list type="bullet">
/// <item>If a context has EF migrations, they are applied.</item>
/// <item>Otherwise its tables are created from the model (only when its schema has no tables yet).</item>
/// </list>
/// Production and the AWS Staging environment never use this: schema changes ship as
/// migrations and run in the dedicated migration step.
/// </summary>
public static class DevelopmentDatabaseInitializer
{
    public static async Task InitializeDevelopmentDatabaseAsync(this WebApplication app)
    {
        ArgumentNullException.ThrowIfNull(app);
        if (app.Environment.IsProduction()
            || !app.Configuration.GetValue<bool>("Database:AutoInitialize"))
        {
            return;
        }

        using var scope = app.Services.CreateScope();
        var logger = scope.ServiceProvider.GetRequiredService<ILoggerFactory>()
            .CreateLogger("Dekovino.DatabaseInitializer");

        // Every module context (each owns one schema), then Identity.
        var registry = scope.ServiceProvider.GetRequiredService<DbContextRegistry>();
        foreach (var contextType in registry.ContextTypes)
        {
            var db = (DbContext)scope.ServiceProvider.GetRequiredService(contextType);
            await InitializeAsync(db, db.Model.GetDefaultSchema() ?? "public", logger).ConfigureAwait(false);
        }

        await InitializeAsync(scope.ServiceProvider.GetRequiredService<PlatformIdentityDbContext>(),
            PlatformIdentityDbContext.Schema, logger).ConfigureAwait(false);

        logger.LogInformation("Development database is ready.");
    }

    private static async Task InitializeAsync(DbContext db, string schema, ILogger logger)
    {
        var name = db.GetType().Name;
        var creator = db.GetService<IRelationalDatabaseCreator>();
        if (!await creator.ExistsAsync().ConfigureAwait(false))
        {
            await creator.CreateAsync().ConfigureAwait(false);
        }

        var tables = await db.Database
            .SqlQueryRaw<int>(
                "SELECT COUNT(*)::int AS \"Value\" FROM information_schema.tables WHERE table_schema = {0} AND table_type = 'BASE TABLE' AND table_name <> '__EFMigrationsHistory'",
                schema)
            .SingleAsync().ConfigureAwait(false);

        if (db.Database.GetMigrations().Any())
        {
            await DatabaseMigrator.EnsureHistoryTableAsync(db).ConfigureAwait(false);
            // Tables created from the model before migrations existed have no history,
            // so applying migrations would fail with "relation ... already exists".
            if (tables > 0 && !(await db.Database.GetAppliedMigrationsAsync().ConfigureAwait(false)).Any())
            {
                throw new InvalidOperationException(
                    $"{name}: schema '{schema}' has tables that were not created by migrations. "
                    + "Drop the local database (and delete the local storage folder) and start again.");
            }

            await db.Database.MigrateAsync().ConfigureAwait(false);
            logger.LogInformation("{Context}: migrations applied.", name);
            return;
        }

        if (tables == 0)
        {
            await creator.CreateTablesAsync().ConfigureAwait(false);
            logger.LogInformation("{Context}: tables created from the model (no migrations yet).", name);
        }
        else
        {
            logger.LogInformation("{Context}: schema '{Schema}' already has tables; left unchanged.", name, schema);
        }
    }
}
