using Dekovino.BuildingBlocks.Identity.Services;

namespace Dekovino.Api.Database;

/// <summary>
/// Keeps the permission table and the Super Administrator role in step with the
/// code in every environment (idempotent): new permissions are added and granted to
/// Super Administrator, and the first admin is created when no users exist. Runs
/// after the schema exists (dev bootstrap locally, the migration step in AWS).
/// Turn off with <c>Database:SyncIdentityOnStartup=false</c>.
/// </summary>
public static class IdentitySync
{
    public static async Task SyncIdentityAsync(this WebApplication app)
    {
        if (!app.Configuration.GetValue("Database:SyncIdentityOnStartup", true))
        {
            return;
        }

        using var scope = app.Services.CreateScope();
        await scope.ServiceProvider.GetRequiredService<IdentitySeeder>().SeedAsync().ConfigureAwait(false);
    }
}
