using Dekovino.Access.Application.Accounts;
using Dekovino.BuildingBlocks.Identity.Services;

namespace Dekovino.Api.Database;

/// <summary>
/// Keeps the permission table and the roles in step with the code and configuration
/// in every environment (idempotent): new permissions are added and granted to Super
/// Administrator, the first admin is created when no users exist, and the roles of
/// <c>Access:UserRoles</c> (client, dealer, employee, designer) get exactly their
/// configured permissions. Runs
/// after the schema exists (dev bootstrap locally, the migration step in AWS).
/// Turn off with <c>Database:SyncIdentityOnStartup=false</c>.
/// </summary>
public static class IdentitySync
{
    public static async Task SyncIdentityAsync(this WebApplication app)
    {
        ArgumentNullException.ThrowIfNull(app);
        if (!app.Configuration.GetValue("Database:SyncIdentityOnStartup", true))
        {
            return;
        }

        using var scope = app.Services.CreateScope();
        await scope.ServiceProvider.GetRequiredService<IdentitySeeder>().SeedAsync().ConfigureAwait(false);
        await scope.ServiceProvider.GetRequiredService<IRoleSync>().SyncAsync().ConfigureAwait(false);
    }
}
