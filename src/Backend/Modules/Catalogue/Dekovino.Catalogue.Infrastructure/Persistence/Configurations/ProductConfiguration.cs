using Dekovino.Catalogue.Domain.Brands;
using Dekovino.Catalogue.Domain.Categories;
using Dekovino.Catalogue.Domain.ECatalogues;
using Dekovino.Catalogue.Domain.Products;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Dekovino.Catalogue.Infrastructure.Persistence.Configurations;

internal sealed class ProductConfiguration : IEntityTypeConfiguration<Product>
{
    public void Configure(EntityTypeBuilder<Product> builder)
    {
        builder.MapCatalogueEntity("Products");
        builder.Ignore(p => p.ClientId);

        builder.Property(p => p.Name).HasMaxLength(Product.NameMaxLength).IsRequired();
        builder.Property(p => p.DesignCode).HasMaxLength(Product.DesignCodeMaxLength).IsRequired();
        builder.Property(p => p.Group).HasMaxLength(Product.GroupMaxLength).IsRequired();
        builder.Property(p => p.Description).HasMaxLength(Product.DescriptionMaxLength);
        builder.Property(p => p.Dimensions).HasMaxLength(Product.DimensionsMaxLength);
        builder.PrimitiveCollection(p => p.Finishes); // JSON array column
        builder.Property(p => p.Status).HasConversion<string>().HasMaxLength(32).IsUnicode(false);
        builder.Property(p => p.ImageKey).HasMaxLength(Product.FileKeyMaxLength).IsRequired();
        builder.Property(p => p.ThumbnailKey).HasMaxLength(Product.FileKeyMaxLength);
        builder.Property(p => p.FullSheetKey).HasMaxLength(Product.FileKeyMaxLength);

        builder.OwnsOne(p => p.Discount, discount =>
        {
            discount.Property(d => d.Type).HasColumnName("DiscountType").HasConversion<string>().HasMaxLength(16).IsUnicode(false);
            discount.Property(d => d.Value).HasColumnName("DiscountValue").HasPrecision(18, 2);
        });

        builder.HasOne<Category>().WithMany().HasForeignKey(p => p.CategoryId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<Brand>().WithMany().HasForeignKey(p => p.BrandId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<ECatalogue>().WithMany().HasForeignKey(p => p.CatalogueId).OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(p => new { p.TenantId, p.DesignCode }).IsUnique().HasFilter("\"IsDeleted\" = false")
            .HasDatabaseName("UX_Products_Tenant_DesignCode_Active");
        builder.HasIndex(p => new { p.TenantId, p.CategoryId, p.BrandId }).HasDatabaseName("IX_Products_Placement");
        builder.HasIndex(p => p.CatalogueId).HasDatabaseName("IX_Products_CatalogueId");
    }
}
