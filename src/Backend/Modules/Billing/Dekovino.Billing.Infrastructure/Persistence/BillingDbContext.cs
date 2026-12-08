using System.Text.Json;
using Dekovino.Billing.Application;
using Dekovino.Billing.Domain.Packages;
using Dekovino.Billing.Domain.Payments;
using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.BuildingBlocks.Auditing;
using Dekovino.BuildingBlocks.Persistence.EFCore.Codes;
using Dekovino.BuildingBlocks.Persistence.EFCore.Context;
using Dekovino.BuildingBlocks.Persistence.EFCore.UnitOfWork;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;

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

    public DbSet<PackagePurchase> PackagePurchases => Set<PackagePurchase>();

    public DbSet<Payment> Payments => Set<Payment>();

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
            b.HasIndex(p => p.Name).IsUnique().HasFilter("\"IsDeleted\" = false").HasDatabaseName("UX_Packages_Name_Active");
        });
        modelBuilder.Entity<PackagePurchase>(b =>
        {
            b.ToTable("PackagePurchases");
            b.HasKey(p => p.Id);
            b.Property(p => p.Id).ValueGeneratedNever();
            b.Property(p => p.Price).HasPrecision(18, 2);
            b.Property(p => p.UsedFor).HasMaxLength(PackagePurchase.UsedForMaxLength).IsUnicode(false);
            b.Property(p => p.CreatedBy).HasMaxLength(256);
            b.Property(p => p.ModifiedBy).HasMaxLength(256);
            b.HasIndex(p => new { p.CustomerUserId, p.PackageId }).HasDatabaseName("IX_PackagePurchases_Customer_Package");
            b.HasIndex(p => p.PaymentId).IsUnique().HasDatabaseName("UX_PackagePurchases_PaymentId");
        });

        modelBuilder.Entity<Payment>(b =>
        {
            b.ToTable("Payments");
            b.HasKey(p => p.Id);
            b.Property(p => p.Id).ValueGeneratedNever();
            b.Property(p => p.Code).HasMaxLength(Payment.CodeMaxLength).IsUnicode(false).IsRequired();
            b.Property(p => p.Purpose).HasMaxLength(Payment.PurposeMaxLength).IsUnicode(false).IsRequired();
            b.Property(p => p.Reference).HasMaxLength(Payment.ReferenceMaxLength).IsRequired();
            b.Property(p => p.Amount).HasPrecision(18, 2);
            b.Property(p => p.Currency).HasMaxLength(3).IsUnicode(false).IsRequired();
            b.Property(p => p.Gateway).HasMaxLength(Payment.GatewayMaxLength).IsUnicode(false).IsRequired();
            b.Property(p => p.GatewayOrderId).HasMaxLength(Payment.GatewayIdMaxLength).IsUnicode(false).IsRequired();
            b.Property(p => p.GatewayPaymentId).HasMaxLength(Payment.GatewayIdMaxLength).IsUnicode(false);
            b.Property(p => p.Method).HasMaxLength(32).IsUnicode(false);
            b.Property(p => p.Status).HasConversion<string>().HasMaxLength(16).IsUnicode(false);
            b.Property(p => p.FailureReason).HasMaxLength(Payment.ReasonMaxLength);
            b.Property(p => p.Details)
                .HasConversion(
                    d => JsonSerializer.Serialize(d, (JsonSerializerOptions?)null),
                    json => JsonSerializer.Deserialize<Dictionary<string, string>>(json, (JsonSerializerOptions?)null) ?? new Dictionary<string, string>(),
                    new ValueComparer<Dictionary<string, string>>(
                        (a, c) => a!.Count == c!.Count && !a.Except(c).Any(),
                        d => d.Aggregate(0, (hash, kv) => HashCode.Combine(hash, kv.Key, kv.Value)),
                        d => new Dictionary<string, string>(d)))
                .HasMaxLength(2000);
            b.Property(p => p.CreatedBy).HasMaxLength(256);
            b.Property(p => p.ModifiedBy).HasMaxLength(256);
            b.HasIndex(p => p.Code).IsUnique().HasDatabaseName("UX_Payments_Code");
            b.HasIndex(p => new { p.Gateway, p.GatewayOrderId }).IsUnique().HasDatabaseName("UX_Payments_GatewayOrder");
            b.HasIndex(p => new { p.Purpose, p.RelatedId }).HasDatabaseName("IX_Payments_Purpose_Related");
            b.HasIndex(p => p.CustomerUserId).HasDatabaseName("IX_Payments_Customer");
        });

        modelBuilder.ApplyConfiguration(new AuditEntryConfiguration(ownsTable: false));
        modelBuilder.HasCodeSequence(BillingCodeKinds.Package);
        modelBuilder.HasCodeSequence(BillingCodeKinds.Payment);
        ApplyGlobalConventions(modelBuilder);
        base.OnModelCreating(modelBuilder);
    }
}

internal sealed class BillingUnitOfWork(BillingDbContext context)
    : EfUnitOfWork<BillingDbContext>(context), IBillingUnitOfWork;
