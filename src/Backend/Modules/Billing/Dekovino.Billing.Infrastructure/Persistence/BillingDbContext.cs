using System.Text.Json;
using Dekovino.Billing.Application;
using Dekovino.Billing.Domain.Invoices;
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

/// <summary>EF Core context for billing (packages, payments and tax invoices), schema "billing".</summary>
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

    public DbSet<Invoice> Invoices => Set<Invoice>();

    public DbSet<InvoiceCounter> InvoiceCounters => Set<InvoiceCounter>();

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
            b.Property(p => p.Invoice)
                .HasConversion(
                    v => JsonSerializer.Serialize(v, (JsonSerializerOptions?)null),
                    json => JsonSerializer.Deserialize<PaymentInvoiceInput>(json, (JsonSerializerOptions?)null))
                .HasMaxLength(4000);
            b.Property(p => p.CreatedBy).HasMaxLength(256);
            b.Property(p => p.ModifiedBy).HasMaxLength(256);
            b.HasIndex(p => p.Code).IsUnique().HasDatabaseName("UX_Payments_Code");
            b.HasIndex(p => new { p.Gateway, p.GatewayOrderId }).IsUnique().HasDatabaseName("UX_Payments_GatewayOrder");
            b.HasIndex(p => new { p.Purpose, p.RelatedId }).HasDatabaseName("IX_Payments_Purpose_Related");
            b.HasIndex(p => p.CustomerUserId).HasDatabaseName("IX_Payments_Customer");
        });

        modelBuilder.Entity<Invoice>(b =>
        {
            b.ToTable("Invoices");
            b.HasKey(i => i.Id);
            b.Property(i => i.Id).ValueGeneratedNever();
            b.Property(i => i.Number).HasMaxLength(Invoice.NumberMaxLength).IsUnicode(false).IsRequired();
            b.Property(i => i.FinancialYear).HasMaxLength(8).IsUnicode(false).IsRequired();
            b.Property(i => i.Kind).HasConversion<string>().HasMaxLength(16).IsUnicode(false);
            b.Property(i => i.PaymentCode).HasMaxLength(Payment.CodeMaxLength).IsUnicode(false).IsRequired();
            b.Property(i => i.PaymentMethod).HasMaxLength(32).IsUnicode(false);
            b.Property(i => i.Purpose).HasMaxLength(Payment.PurposeMaxLength).IsUnicode(false).IsRequired();
            b.Property(i => i.Reference).HasMaxLength(Payment.ReferenceMaxLength).IsRequired();
            b.Property(i => i.SellerName).HasMaxLength(Invoice.NameMaxLength).IsRequired();
            b.Property(i => i.SellerAddress).HasMaxLength(Invoice.AddressMaxLength).IsRequired();
            b.Property(i => i.SellerGstin).HasMaxLength(15).IsUnicode(false).IsRequired();
            b.Property(i => i.BuyerName).HasMaxLength(Invoice.NameMaxLength).IsRequired();
            b.Property(i => i.BuyerCompany).HasMaxLength(Invoice.NameMaxLength);
            b.Property(i => i.BuyerGstin).HasMaxLength(15).IsUnicode(false);
            b.Property(i => i.BuyerAddress).HasMaxLength(Invoice.AddressMaxLength);
            b.Property(i => i.BuyerEmail).HasMaxLength(256);
            b.Property(i => i.BuyerMobile).HasMaxLength(32).IsUnicode(false);
            b.Property(i => i.PlaceOfSupply).HasMaxLength(2).IsUnicode(false).IsRequired();
            b.Property(i => i.Description).HasMaxLength(Invoice.DescriptionMaxLength).IsRequired();
            b.Property(i => i.HsnSac).HasMaxLength(8).IsUnicode(false).IsRequired();
            b.Property(i => i.Quantity).HasPrecision(18, 3);
            b.Property(i => i.Unit).HasMaxLength(16).IsRequired();
            b.Property(i => i.TaxRatePercent).HasPrecision(5, 2);
            b.Property(i => i.Discount).HasPrecision(18, 2);
            b.Property(i => i.TaxableValue).HasPrecision(18, 2);
            b.Property(i => i.Cgst).HasPrecision(18, 2);
            b.Property(i => i.Sgst).HasPrecision(18, 2);
            b.Property(i => i.Igst).HasPrecision(18, 2);
            b.Property(i => i.Total).HasPrecision(18, 2);
            b.Property(i => i.Currency).HasMaxLength(3).IsUnicode(false).IsRequired();
            b.Property(i => i.CreatedBy).HasMaxLength(256);
            b.Property(i => i.ModifiedBy).HasMaxLength(256);
            b.Ignore(i => i.SellerStateCode);
            b.Ignore(i => i.IsInterState);
            b.Ignore(i => i.TaxTotal);
            b.HasIndex(i => i.Number).IsUnique().HasDatabaseName("UX_Invoices_Number");
            b.HasIndex(i => i.PaymentId).IsUnique().HasDatabaseName("UX_Invoices_PaymentId");
            b.HasIndex(i => new { i.FinancialYear, i.Sequence }).IsUnique().HasDatabaseName("UX_Invoices_Year_Sequence");
            b.HasIndex(i => new { i.CustomerUserId, i.RelatedId }).HasDatabaseName("IX_Invoices_Customer_Related");
            b.HasIndex(i => i.InvoiceDate).HasDatabaseName("IX_Invoices_Date");
        });
        modelBuilder.Entity<InvoiceCounter>(b =>
        {
            b.ToTable("InvoiceCounters");
            b.HasKey(c => c.FinancialYear);
            b.Property(c => c.FinancialYear).HasMaxLength(8).IsUnicode(false);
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
