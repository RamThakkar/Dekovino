using Dekovino.Access.Application;
using Dekovino.Access.Domain.Dashboards;
using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.BuildingBlocks.Auditing;
using Dekovino.BuildingBlocks.Persistence.EFCore.Codes;
using Dekovino.BuildingBlocks.Persistence.EFCore.Context;
using Dekovino.BuildingBlocks.Persistence.EFCore.UnitOfWork;
using Microsoft.EntityFrameworkCore;

namespace Dekovino.Access.Infrastructure.Persistence;

/// <summary>
/// EF Core context for the Access module's own data (dashboard grants), schema
/// "access". Users, roles and permissions stay in the Identity context.
/// </summary>
public sealed class AccessDbContext : AuditableDbContext
{
    public const string Schema = "access";

    public AccessDbContext(DbContextOptions<AccessDbContext> options, IClock clock, ICurrentUser currentUser)
        : base(options, clock, currentUser)
    {
    }

    public DbSet<DashboardGrant> DashboardGrants => Set<DashboardGrant>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        ArgumentNullException.ThrowIfNull(modelBuilder);
        modelBuilder.HasDefaultSchema(Schema);
        modelBuilder.Entity<DashboardGrant>(b =>
        {
            b.ToTable("DashboardGrants");
            b.HasKey(g => g.Id);
            b.Property(g => g.Id).ValueGeneratedNever();
            b.Ignore(g => g.ClientId);
            b.Property(g => g.Code).HasMaxLength(DashboardGrant.CodeMaxLength).IsUnicode(false).IsRequired();
            b.Property(g => g.DashboardKey).HasMaxLength(DashboardGrant.DashboardKeyMaxLength).IsUnicode(false).IsRequired();
            b.Property(g => g.CreatedBy).HasMaxLength(256);
            b.Property(g => g.ModifiedBy).HasMaxLength(256);
            b.Property(g => g.DeletedBy).HasMaxLength(256);

            // UserId is an Identity user (another schema): no foreign key.
            b.HasIndex(g => g.Code).IsUnique().HasDatabaseName("UX_DashboardGrants_Code");
            b.HasIndex(g => new { g.UserId, g.DashboardKey }).IsUnique().HasFilter("\"IsDeleted\" = false")
                .HasDatabaseName("UX_DashboardGrants_User_Dashboard_Active");
            b.HasIndex(g => new { g.TenantId, g.ValidTill }).HasDatabaseName("IX_DashboardGrants_Tenant_ValidTill");
        });
        modelBuilder.ApplyConfiguration(new AuditEntryConfiguration(ownsTable: false));
        modelBuilder.HasCodeSequence(AccessCodeKinds.DashboardGrant);
        ApplyGlobalConventions(modelBuilder);
        base.OnModelCreating(modelBuilder);
    }
}

internal sealed class AccessUnitOfWork(AccessDbContext context)
    : EfUnitOfWork<AccessDbContext>(context), IAccessUnitOfWork;
