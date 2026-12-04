using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.BuildingBlocks.Auditing;
using Dekovino.BuildingBlocks.Persistence.EFCore.Context;
using Dekovino.BuildingBlocks.Persistence.EFCore.UnitOfWork;
using Dekovino.Customers.Application;
using Dekovino.Customers.Domain.Customers;
using Dekovino.Customers.Domain.Otp;
using Microsoft.EntityFrameworkCore;

namespace Dekovino.Customers.Infrastructure.Persistence;

/// <summary>EF Core context for customers (accounts, addresses, wishlist, sign-in codes), schema "customers".</summary>
public sealed class CustomersDbContext : AuditableDbContext
{
    public const string Schema = "customers";

    public CustomersDbContext(DbContextOptions<CustomersDbContext> options, IClock clock, ICurrentUser currentUser)
        : base(options, clock, currentUser)
    {
    }

    public DbSet<Customer> Customers => Set<Customer>();

    public DbSet<OtpChallenge> OtpChallenges => Set<OtpChallenge>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        ArgumentNullException.ThrowIfNull(modelBuilder);
        modelBuilder.HasDefaultSchema(Schema);

        modelBuilder.Entity<Customer>(b =>
        {
            b.ToTable("Customers");
            b.HasKey(c => c.Id);
            b.Property(c => c.Id).ValueGeneratedNever();
            b.Property(c => c.Mobile).HasMaxLength(Customer.MobileMaxLength).IsUnicode(false).IsRequired();
            b.Property(c => c.Name).HasMaxLength(Customer.NameMaxLength);
            b.Property(c => c.Email).HasMaxLength(Customer.EmailMaxLength);
            b.Property(c => c.TermsVersion).HasMaxLength(Customer.TermsVersionMaxLength).IsRequired();
            b.Property(c => c.CreatedBy).HasMaxLength(256);
            b.Property(c => c.ModifiedBy).HasMaxLength(256);
            b.Ignore(c => c.IsProfileComplete);
            b.HasIndex(c => c.UserId).IsUnique().HasDatabaseName("UX_Customers_UserId");
            b.HasIndex(c => c.Mobile).IsUnique().HasDatabaseName("UX_Customers_Mobile");

            b.OwnsMany(c => c.Addresses, a =>
            {
                a.ToTable("CustomerAddresses");
                a.WithOwner().HasForeignKey("CustomerId");
                a.HasKey(x => x.Id);
                a.Property(x => x.Id).ValueGeneratedNever();
                a.Property(x => x.Label).HasMaxLength(CustomerAddress.LabelMaxLength);
                a.Property(x => x.RecipientName).HasMaxLength(CustomerAddress.NameMaxLength).IsRequired();
                a.Property(x => x.RecipientMobile).HasMaxLength(Customer.MobileMaxLength).IsUnicode(false).IsRequired();
                a.Property(x => x.Line).HasMaxLength(CustomerAddress.LineMaxLength).IsRequired();
                a.Property(x => x.City).HasMaxLength(CustomerAddress.PlaceMaxLength);
                a.Property(x => x.State).HasMaxLength(CustomerAddress.PlaceMaxLength);
                a.Property(x => x.Pincode).HasMaxLength(6).IsUnicode(false).IsRequired();
            });
            b.Navigation(c => c.Addresses).UsePropertyAccessMode(PropertyAccessMode.Field);

            b.OwnsMany(c => c.Wishlist, w =>
            {
                w.ToTable("WishlistItems");
                w.WithOwner().HasForeignKey("CustomerId");
                w.Property(x => x.ProductId).ValueGeneratedNever(); // part of the key, set by the app
                w.HasKey("CustomerId", nameof(WishlistItem.ProductId));
            });
            b.Navigation(c => c.Wishlist).UsePropertyAccessMode(PropertyAccessMode.Field);
        });

        modelBuilder.Entity<OtpChallenge>(b =>
        {
            b.ToTable("OtpChallenges");
            b.HasKey(c => c.Id);
            b.Property(c => c.Id).ValueGeneratedNever();
            b.Property(c => c.Mobile).HasMaxLength(Customer.MobileMaxLength).IsUnicode(false).IsRequired();
            b.Property(c => c.CodeHash).HasMaxLength(OtpChallenge.HashLength).IsUnicode(false).IsRequired();
            b.HasIndex(c => new { c.Mobile, c.SentAtUtc }).HasDatabaseName("IX_OtpChallenges_Mobile_SentAtUtc");
        });

        modelBuilder.ApplyConfiguration(new AuditEntryConfiguration(ownsTable: false));
        ApplyGlobalConventions(modelBuilder);
        base.OnModelCreating(modelBuilder);
    }
}

internal sealed class CustomersUnitOfWork(CustomersDbContext context)
    : EfUnitOfWork<CustomersDbContext>(context), ICustomersUnitOfWork;
