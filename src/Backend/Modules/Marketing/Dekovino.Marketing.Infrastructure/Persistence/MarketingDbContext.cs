using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.BuildingBlocks.Auditing;
using Dekovino.BuildingBlocks.Persistence.EFCore.Codes;
using Dekovino.BuildingBlocks.Persistence.EFCore.Context;
using Dekovino.Marketing.Application;
using Dekovino.Marketing.Domain.Promotions;
using Microsoft.EntityFrameworkCore;

namespace Dekovino.Marketing.Infrastructure.Persistence;

/// <summary>EF Core context for promotions, schema "marketing". Promotions are tenant-owned (per client).</summary>
public sealed class MarketingDbContext : AuditableDbContext
{
    public const string Schema = "marketing";

    public MarketingDbContext(DbContextOptions<MarketingDbContext> options, IClock clock, ICurrentUser currentUser)
        : base(options, clock, currentUser)
    {
    }

    public DbSet<Promotion> Promotions => Set<Promotion>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        ArgumentNullException.ThrowIfNull(modelBuilder);

        modelBuilder.HasDefaultSchema(Schema);
        modelBuilder.Entity<Promotion>(b =>
        {
            b.ToTable("Promotions");
            b.HasKey(p => p.Id);
            b.Property(p => p.Id).ValueGeneratedNever();
            b.Ignore(p => p.ClientId);
            b.Property(p => p.Kind).HasConversion<string>().HasMaxLength(32).IsUnicode(false);
            b.Property(p => p.Code).HasMaxLength(Promotion.CodeMaxLength).IsUnicode(false).IsRequired();
            b.Property(p => p.Name).HasMaxLength(Promotion.NameMaxLength).IsRequired();
            b.Property(p => p.Condition).HasMaxLength(Promotion.ConditionMaxLength);
            b.OwnsOne(p => p.Discount, d =>
            {
                d.Property(x => x.Type).HasColumnName("DiscountType").HasConversion<string>().HasMaxLength(16).IsUnicode(false);
                d.Property(x => x.Value).HasColumnName("DiscountValue").HasPrecision(18, 2);
            });
            b.Navigation(p => p.Discount).IsRequired();
            b.Property(p => p.CreatedBy).HasMaxLength(256);
            b.Property(p => p.ModifiedBy).HasMaxLength(256);
            b.Property(p => p.DeletedBy).HasMaxLength(256);

            // Category, brand, product and e-catalogue are Catalogue ids (another module): no foreign keys.
            b.HasIndex(p => p.Code).IsUnique().HasDatabaseName("UX_Promotions_Code");
            b.HasIndex(p => new { p.Kind, p.TenantId, p.Name }).IsUnique().HasFilter("\"IsDeleted\" = false")
                .HasDatabaseName("UX_Promotions_Kind_Tenant_Name_Active");
            b.HasIndex(p => new { p.Kind, p.ValidTill }).HasDatabaseName("IX_Promotions_Kind_ValidTill");
            b.HasIndex(p => p.ProductId).HasDatabaseName("IX_Promotions_ProductId");
        });

        modelBuilder.ApplyConfiguration(new AuditEntryConfiguration(ownsTable: false));
        modelBuilder.HasCodeSequence(MarketingCodeKinds.PromoCode);
        modelBuilder.HasCodeSequence(MarketingCodeKinds.DiscountedRange);

        ApplyGlobalConventions(modelBuilder);
        base.OnModelCreating(modelBuilder);
    }
}
