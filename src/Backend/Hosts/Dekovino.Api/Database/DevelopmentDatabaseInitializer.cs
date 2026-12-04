using Dekovino.BuildingBlocks.Identity.Persistence;
using Dekovino.BuildingBlocks.Identity.Services;
using Dekovino.BuildingBlocks.Persistence.EFCore.Modules;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Storage;

namespace Dekovino.Api.Database;

/// <summary>
/// Local-development database bootstrap so a new contributor can run the API with
/// nothing but an empty SQL Server. Enabled only when <c>Database:AutoInitialize</c>
/// is true AND the environment is Development (see <see cref="Program"/>).
/// <list type="bullet">
/// <item>If a context has EF migrations, they are applied.</item>
/// <item>Otherwise its tables are created from the model (only when its schema has no tables yet).</item>
/// <item>Then the identity seed runs (permissions, Super Administrator role, seed admin).</item>
/// </list>
/// Production and staging never use this: schema changes ship as migrations and run
/// in the dedicated migration step.
/// </summary>
public static class DevelopmentDatabaseInitializer
{
    public static async Task InitializeDevelopmentDatabaseAsync(this WebApplication app)
    {
        if (!app.Environment.IsDevelopment()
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
            await InitializeAsync(db, db.Model.GetDefaultSchema() ?? "dbo", logger).ConfigureAwait(false);
        }

        await InitializeAsync(scope.ServiceProvider.GetRequiredService<PlatformIdentityDbContext>(),
            PlatformIdentityDbContext.Schema, logger).ConfigureAwait(false);

        await scope.ServiceProvider.GetRequiredService<IdentitySeeder>().SeedAsync().ConfigureAwait(false);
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

        if (db.Database.GetMigrations().Any())
        {
            await db.Database.MigrateAsync().ConfigureAwait(false);
            logger.LogInformation("{Context}: migrations applied.", name);
            return;
        }

        var tables = await db.Database
            .SqlQueryRaw<int>(
                "SELECT COUNT(*) AS [Value] FROM sys.tables t JOIN sys.schemas s ON s.schema_id = t.schema_id WHERE s.name = {0}",
                schema)
            .SingleAsync().ConfigureAwait(false);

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
