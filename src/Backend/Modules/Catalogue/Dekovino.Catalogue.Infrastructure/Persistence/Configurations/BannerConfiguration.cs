using Dekovino.Catalogue.Domain.Banners;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Dekovino.Catalogue.Infrastructure.Persistence.Configurations;

internal sealed class BannerConfiguration : IEntityTypeConfiguration<Banner>
{
    public void Configure(EntityTypeBuilder<Banner> builder)
    {
        builder.MapCatalogueEntity("Banners");
        builder.Property(b => b.Name).HasMaxLength(Banner.NameMaxLength).IsRequired();
        builder.Property(b => b.Description).HasMaxLength(Banner.DescriptionMaxLength);
        builder.Property(b => b.ActionLabel).HasMaxLength(Banner.ActionLabelMaxLength).IsRequired();
        builder.Property(b => b.Link).HasMaxLength(Banner.LinkMaxLength);
        builder.Property(b => b.Status).HasConversion<string>().HasMaxLength(32).IsUnicode(false);
        builder.Property(b => b.ImageKey).HasMaxLength(Banner.FileKeyMaxLength).IsRequired();
        builder.HasIndex(b => new { b.Status, b.Sequence }).HasDatabaseName("IX_Banners_Status_Sequence");
    }
}
