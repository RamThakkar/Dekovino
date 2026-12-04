using Dekovino.Catalogue.Domain.Brands;
using Dekovino.Catalogue.Domain.Categories;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Dekovino.Catalogue.Infrastructure.Persistence.Configurations;

internal sealed class BrandConfiguration : IEntityTypeConfiguration<Brand>
{
    public void Configure(EntityTypeBuilder<Brand> builder)
    {
        builder.ToTable("Brands");
        builder.HasKey(b => b.Id);
        builder.Property(b => b.Id).ValueGeneratedNever();
        builder.Ignore(b => b.ClientId);

        builder.Property(b => b.Code).HasMaxLength(Brand.CodeMaxLength).IsUnicode(false).IsRequired();
        builder.Property(b => b.Name).HasMaxLength(Brand.NameMaxLength).IsRequired();
        builder.Property(b => b.Status).HasConversion<string>().HasMaxLength(32).IsUnicode(false);
        builder.Property(b => b.ThumbnailKey).HasMaxLength(Brand.FileKeyMaxLength);
        builder.Property(b => b.CreatedBy).HasMaxLength(256);
        builder.Property(b => b.ModifiedBy).HasMaxLength(256);
        builder.Property(b => b.DeletedBy).HasMaxLength(256);

        builder.HasIndex(b => b.Code).IsUnique().HasDatabaseName("UX_Brands_Code");
        builder.HasIndex(b => new { b.TenantId, b.Name }).IsUnique().HasFilter("[IsDeleted] = 0")
            .HasDatabaseName("UX_Brands_Tenant_Name_Active");

        // TenantId is a Partners client id (another module): no cross-schema foreign key.
        builder.OwnsMany(b => b.Categories, category =>
        {
            category.ToTable("BrandCategories");
            category.WithOwner().HasForeignKey("BrandId");
            category.HasKey("BrandId", nameof(BrandCategory.CategoryId));
            category.HasOne<Category>().WithMany().HasForeignKey(c => c.CategoryId).OnDelete(DeleteBehavior.Restrict);
        });
        builder.Navigation(b => b.Categories).UsePropertyAccessMode(PropertyAccessMode.Field);
    }
}
