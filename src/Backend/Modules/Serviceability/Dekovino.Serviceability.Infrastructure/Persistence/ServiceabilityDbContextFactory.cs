using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace Dekovino.Serviceability.Infrastructure.Persistence;

/// <summary>
/// Design-time factory used by `dotnet ef` to create migrations without booting
/// the API host. The connection string is read from the EF design-time env var
/// so no production secret is baked in.
/// </summary>
public sealed class ServiceabilityDbContextFactory : IDesignTimeDbContextFactory<ServiceabilityDbContext>
{
    public ServiceabilityDbContext CreateDbContext(string[] args)
    {
        var connectionString =
            Environment.GetEnvironmentVariable("SERVICEABILITY_DB_CONNECTION")
            ?? "Server=localhost;Database=Dekovino_Design;Trusted_Connection=True;TrustServerCertificate=True;";

        var options = new DbContextOptionsBuilder<ServiceabilityDbContext>()
            .UseSqlServer(connectionString, sql =>
                sql.MigrationsHistoryTable("__EFMigrationsHistory", ServiceabilityDbContext.Schema))
            .Options;

        // Design-time stand-ins: no real user/tenant context during migration gen.
        return new ServiceabilityDbContext(options, new SystemClock(), new DesignTimeCurrentUser());
    }

    private sealed class DesignTimeCurrentUser : ICurrentUser
    {
        public string? UserId => "design-time";

        public string? UserName => "design-time";

        public bool IsAuthenticated => false;

        public Guid? TenantId => null;

        public bool IsPlatformScope => true;

        public bool IsInRole(string role) => false;

        public bool HasPermission(string permission) => false;
    }
}
