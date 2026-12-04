using Dekovino.Catalogue.Domain.Brands;
using Dekovino.Catalogue.Domain.Categories;
using Dekovino.Catalogue.Domain.ECatalogues;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Dekovino.Catalogue.Infrastructure.Persistence.Configurations;

internal sealed class ECatalogueConfiguration : IEntityTypeConfiguration<ECatalogue>
{
    public void Configure(EntityTypeBuilder<ECatalogue> builder)
    {
        builder.MapCatalogueEntity("ECatalogues");
        builder.Ignore(c => c.ClientId);
        builder.Property(c => c.Name).HasMaxLength(ECatalogue.NameMaxLength).IsRequired();
        builder.Property(c => c.FileKey).HasMaxLength(ECatalogue.FileKeyMaxLength).IsRequired();

        builder.HasOne<Category>().WithMany().HasForeignKey(c => c.CategoryId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<Brand>().WithMany().HasForeignKey(c => c.BrandId).OnDelete(DeleteBehavior.Restrict);
        builder.HasIndex(c => new { c.TenantId, c.BrandId }).HasDatabaseName("IX_ECatalogues_Tenant_Brand");
    }
}
