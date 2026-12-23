using Dekovino.Catalogue.Domain.Categories;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Dekovino.Catalogue.Infrastructure.Persistence.Configurations;

internal sealed class CategoryConfiguration : IEntityTypeConfiguration<Category>
{
    public void Configure(EntityTypeBuilder<Category> builder)
    {
        builder.ToTable("Categories");
        builder.HasKey(c => c.Id);
        builder.Property(c => c.Id).ValueGeneratedNever();
        builder.Property(c => c.Slug).HasMaxLength(Category.SlugMaxLength).IsUnicode(false).IsRequired();
        builder.Property(c => c.Name).HasMaxLength(Category.NameMaxLength).IsRequired();
        builder.Property(c => c.ThumbnailKey).HasMaxLength(Category.FileKeyMaxLength);
        builder.Property(c => c.CreatedBy).HasMaxLength(256);
        builder.Property(c => c.ModifiedBy).HasMaxLength(256);

        builder.HasIndex(c => c.Slug).IsUnique().HasDatabaseName("UX_Categories_Slug");
        builder.HasIndex(c => c.Name).IsUnique().HasDatabaseName("UX_Categories_Name");
    }
}
