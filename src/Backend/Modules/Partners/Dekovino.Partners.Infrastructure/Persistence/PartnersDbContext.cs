using System.Reflection;
using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.BuildingBlocks.Auditing;
using Dekovino.BuildingBlocks.Persistence.EFCore.Codes;
using Dekovino.BuildingBlocks.Persistence.EFCore.Context;
using Dekovino.Partners.Application;
using Dekovino.Partners.Domain.Clients;
using Dekovino.Partners.Domain.Dealers;
using Microsoft.EntityFrameworkCore;

namespace Dekovino.Partners.Infrastructure.Persistence;

/// <summary>
/// EF Core context for clients and dealers, schema "partners". Dealers are
/// tenant-owned (TenantId = client id), so tenant filters and write guards from
/// <see cref="AuditableDbContext"/> apply. Maps the shared audit table without
/// owning it, so changes here are audited in the same transaction.
/// </summary>
public sealed class PartnersDbContext : AuditableDbContext
{
    public const string Schema = "partners";

    public PartnersDbContext(DbContextOptions<PartnersDbContext> options, IClock clock, ICurrentUser currentUser)
        : base(options, clock, currentUser)
    {
    }

    public DbSet<Client> Clients => Set<Client>();

    public DbSet<Dealer> Dealers => Set<Dealer>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        ArgumentNullException.ThrowIfNull(modelBuilder);

        modelBuilder.HasDefaultSchema(Schema);
        modelBuilder.ApplyConfigurationsFromAssembly(Assembly.GetExecutingAssembly());
        modelBuilder.ApplyConfiguration(new AuditEntryConfiguration(ownsTable: false));
        modelBuilder.HasCodeSequence(PartnerCodeKinds.Client);
        modelBuilder.HasCodeSequence(PartnerCodeKinds.Dealer);

        ApplyGlobalConventions(modelBuilder);
        base.OnModelCreating(modelBuilder);
    }
}
