using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.BuildingBlocks.Auditing;
using Dekovino.BuildingBlocks.Persistence.EFCore.Codes;
using Dekovino.BuildingBlocks.Persistence.EFCore.Context;
using Dekovino.BuildingBlocks.Persistence.EFCore.UnitOfWork;
using Dekovino.Ordering.Application;
using Dekovino.Ordering.Domain.Carts;
using Dekovino.Ordering.Domain.Orders;
using Microsoft.EntityFrameworkCore;

namespace Dekovino.Ordering.Infrastructure.Persistence;

/// <summary>EF Core context for orders, schema "ordering". Orders are tenant-owned (per client).</summary>
public sealed class OrderingDbContext : AuditableDbContext
{
    public const string Schema = "ordering";

    public OrderingDbContext(DbContextOptions<OrderingDbContext> options, IClock clock, ICurrentUser currentUser)
        : base(options, clock, currentUser)
    {
    }

    public DbSet<Order> Orders => Set<Order>();

    public DbSet<Cart> Carts => Set<Cart>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        ArgumentNullException.ThrowIfNull(modelBuilder);
        modelBuilder.HasDefaultSchema(Schema);
        modelBuilder.Entity<Order>(b =>
        {
            b.ToTable("Orders");
            b.HasKey(o => o.Id);
            b.Property(o => o.Id).ValueGeneratedNever();
            b.Ignore(o => o.ClientId);
            b.Ignore(o => o.IsQuotePending);
            b.Ignore(o => o.NeedsReconfirmation);
            b.Ignore(o => o.IsPaid);
            b.Property(o => o.Code).HasMaxLength(Order.CodeMaxLength).IsUnicode(false).IsRequired();
            b.Property(o => o.Route).HasConversion<string>().HasMaxLength(16).IsUnicode(false);
            // Stored as its number: queries compare statuses by flow order (>=, <), which strings would sort alphabetically.
            b.Property(o => o.Status);
            b.Property(o => o.Total).HasPrecision(18, 2);
            b.Property(o => o.ChallanKey).HasMaxLength(512);
            b.Property(o => o.PromoCode).HasMaxLength(150);
            b.Property(o => o.DiscountAmount).HasPrecision(18, 2);
            b.Property(o => o.AmountPaid).HasPrecision(18, 2);
            b.Property(o => o.PaymentReference).HasMaxLength(Order.CodeMaxLength).IsUnicode(false);
            b.Property(o => o.CreatedBy).HasMaxLength(256);
            b.Property(o => o.ModifiedBy).HasMaxLength(256);

            b.OwnsOne(o => o.Customer, c =>
            {
                c.Property(x => x.Name).HasColumnName("CustomerName").HasMaxLength(Order.NameMaxLength).IsRequired();
                c.Property(x => x.Mobile).HasColumnName("CustomerMobile").HasMaxLength(20).IsUnicode(false);
                c.Property(x => x.DeliveryAddress).HasColumnName("DeliveryAddress").HasMaxLength(Order.AddressMaxLength).IsRequired();
                c.Property(x => x.DeliveryPincode).HasColumnName("DeliveryPincode").HasMaxLength(6).IsFixedLength().IsUnicode(false);
            });
            b.Navigation(o => o.Customer).IsRequired();

            // Product and brand are Catalogue ids (another module): stored with their names, no foreign keys.
            b.OwnsOne(o => o.Item, i =>
            {
                i.Property(x => x.ProductId).HasColumnName("ProductId");
                i.Property(x => x.ProductName).HasColumnName("ProductName").HasMaxLength(200).IsRequired();
                i.Property(x => x.DesignCode).HasColumnName("DesignCode").HasMaxLength(64).IsRequired();
                i.Property(x => x.BrandId).HasColumnName("BrandId");
                i.Property(x => x.BrandName).HasColumnName("BrandName").HasMaxLength(100);
                i.Property(x => x.Quantity).HasColumnName("Quantity");
                i.Property(x => x.Finish).HasColumnName("Finish").HasMaxLength(100);
            });
            b.Navigation(o => o.Item).IsRequired();

            b.OwnsMany(o => o.History, h =>
            {
                h.ToTable("OrderStatusHistory");
                h.WithOwner().HasForeignKey("OrderId");
                h.Property<int>("Id").ValueGeneratedOnAdd();
                h.HasKey("Id");
                h.Property(x => x.From).HasConversion<string>().HasMaxLength(32).IsUnicode(false);
                h.Property(x => x.To).HasConversion<string>().HasMaxLength(32).IsUnicode(false);
                h.Property(x => x.By).HasMaxLength(256);
                h.Property(x => x.Note).HasMaxLength(Order.NoteMaxLength);
            });
            b.Navigation(o => o.History).UsePropertyAccessMode(PropertyAccessMode.Field);

            b.HasIndex(o => o.Code).IsUnique().HasDatabaseName("UX_Orders_Code");
            b.HasIndex(o => new { o.TenantId, o.PlacedAtUtc }).HasDatabaseName("IX_Orders_Tenant_Placed");
            b.HasIndex(o => new { o.Status, o.StatusChangedAtUtc }).HasDatabaseName("IX_Orders_Status_Changed");
            b.HasIndex(o => o.DealerId).HasDatabaseName("IX_Orders_DealerId");
            b.HasIndex(o => new { o.CustomerUserId, o.PlacedAtUtc }).HasDatabaseName("IX_Orders_Customer_Placed");
        });

        modelBuilder.Entity<Cart>(b =>
        {
            b.ToTable("Carts");
            b.HasKey(c => c.Id);
            b.Property(c => c.Id).ValueGeneratedNever();
            b.Property(c => c.CreatedBy).HasMaxLength(256);
            b.Property(c => c.ModifiedBy).HasMaxLength(256);
            b.HasIndex(c => c.CustomerUserId).IsUnique().HasDatabaseName("UX_Carts_CustomerUserId");
            b.OwnsMany(c => c.Lines, l =>
            {
                l.ToTable("CartLines");
                l.WithOwner().HasForeignKey("CartId");
                l.Property(x => x.ProductId).ValueGeneratedNever(); // part of the key, set by the app
                l.Property(x => x.Finish).HasMaxLength(CartLine.FinishMaxLength);
                l.HasKey("CartId", nameof(CartLine.ProductId));
            });
            b.Navigation(c => c.Lines).UsePropertyAccessMode(PropertyAccessMode.Field);
        });
        modelBuilder.ApplyConfiguration(new AuditEntryConfiguration(ownsTable: false));
        modelBuilder.HasCodeSequence(OrderingCodeKinds.Order);
        ApplyGlobalConventions(modelBuilder);
        base.OnModelCreating(modelBuilder);
    }
}

internal sealed class OrderingUnitOfWork(OrderingDbContext context)
    : EfUnitOfWork<OrderingDbContext>(context), IOrderingUnitOfWork;
