using System.Reflection;
using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.BuildingBlocks.Auditing;
using Dekovino.BuildingBlocks.Persistence.EFCore.Context;
using Dekovino.Serviceability.Domain.Pincodes;
using Microsoft.EntityFrameworkCore;

namespace Dekovino.Serviceability.Infrastructure.Persistence;

/// <summary>
/// EF Core context for the Serviceability bounded context. Lives in the "serviceability"
/// schema. Inherits UTC auditing, soft-delete and tenant filtering from
/// <see cref="AuditableDbContext"/>.
/// </summary>
public sealed class ServiceabilityDbContext : AuditableDbContext
{
    public const string Schema = "serviceability";

    public ServiceabilityDbContext(
        DbContextOptions<ServiceabilityDbContext> options,
        IClock clock,
        ICurrentUser currentUser)
        : base(options, clock, currentUser)
    {
    }

    public DbSet<ServiceablePincode> ServiceablePincodes => Set<ServiceablePincode>();

    /// <summary>The shared audit trail (schema "audit"). This context owns the table (creates it in its migrations).</summary>
    public DbSet<AuditEntry> AuditEntries => Set<AuditEntry>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        ArgumentNullException.ThrowIfNull(modelBuilder);

        modelBuilder.HasDefaultSchema(Schema);

        // Apply all IEntityTypeConfiguration<> in this assembly.
        modelBuilder.ApplyConfigurationsFromAssembly(Assembly.GetExecutingAssembly());

        // Map the shared audit table (lives in the "audit" schema, overriding the
        // module default schema set above).
        modelBuilder.ApplyConfiguration(new AuditEntryConfiguration(ownsTable: true));

        // Wire soft-delete + tenant global query filters (must run after config).
        ApplyGlobalConventions(modelBuilder);

        base.OnModelCreating(modelBuilder);
    }
}
