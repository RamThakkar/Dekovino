using Dekovino.Billing.Application;
using Dekovino.Billing.Domain.Packages;
using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.BuildingBlocks.Auditing;
using Dekovino.BuildingBlocks.Persistence.EFCore.Codes;
using Dekovino.BuildingBlocks.Persistence.EFCore.Context;
using Dekovino.BuildingBlocks.Persistence.EFCore.UnitOfWork;
using Microsoft.EntityFrameworkCore;

namespace Dekovino.Billing.Infrastructure.Persistence;

/// <summary>EF Core context for billing (packages so far), schema "billing".</summary>
public sealed class BillingDbContext : AuditableDbContext
{
    public const string Schema = "billing";

    public BillingDbContext(DbContextOptions<BillingDbContext> options, IClock clock, ICurrentUser currentUser)
        : base(options, clock, currentUser)
    {
    }

    public DbSet<Package> Packages => Set<Package>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        ArgumentNullException.ThrowIfNull(modelBuilder);
        modelBuilder.HasDefaultSchema(Schema);
        modelBuilder.Entity<Package>(b =>
        {
            b.ToTable("Packages");
            b.HasKey(p => p.Id);
            b.Property(p => p.Id).ValueGeneratedNever();
            b.Property(p => p.Code).HasMaxLength(Package.CodeMaxLength).IsUnicode(false).IsRequired();
            b.Property(p => p.Name).HasMaxLength(Package.NameMaxLength).IsRequired();
            b.Property(p => p.Description).HasMaxLength(Package.DescriptionMaxLength);
            b.Property(p => p.Price).HasPrecision(18, 2);
            b.Property(p => p.CreatedBy).HasMaxLength(256);
            b.Property(p => p.ModifiedBy).HasMaxLength(256);
            b.Property(p => p.DeletedBy).HasMaxLength(256);
            b.HasIndex(p => p.Code).IsUnique().HasDatabaseName("UX_Packages_Code");
            b.HasIndex(p => p.Name).IsUnique().HasFilter("[IsDeleted] = 0").HasDatabaseName("UX_Packages_Name_Active");
        });
        modelBuilder.ApplyConfiguration(new AuditEntryConfiguration(ownsTable: false));
        modelBuilder.HasCodeSequence(BillingCodeKinds.Package);
        ApplyGlobalConventions(modelBuilder);
        base.OnModelCreating(modelBuilder);
    }
}

internal sealed class BillingUnitOfWork(BillingDbContext context)
    : EfUnitOfWork<BillingDbContext>(context), IBillingUnitOfWork;
