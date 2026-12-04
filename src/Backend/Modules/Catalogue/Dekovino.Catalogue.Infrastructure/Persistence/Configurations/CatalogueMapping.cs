using Dekovino.Catalogue.Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Dekovino.Catalogue.Infrastructure.Persistence.Configurations;

internal static class CatalogueMapping
{
    /// <summary>Key, code and audit/soft-delete columns every catalogue aggregate has.</summary>
    public static void MapCatalogueEntity<T>(this EntityTypeBuilder<T> builder, string table, string codeProperty = "Code")
        where T : CatalogueEntity
    {
        builder.ToTable(table);
        builder.HasKey(e => e.Id);
        builder.Property(e => e.Id).ValueGeneratedNever();
        builder.Property<string>(codeProperty).HasMaxLength(CatalogueEntity.CodeMaxLength).IsUnicode(false).IsRequired();
        builder.HasIndex(codeProperty).IsUnique().HasDatabaseName($"UX_{table}_Code");
        builder.Property(e => e.CreatedBy).HasMaxLength(256);
        builder.Property(e => e.ModifiedBy).HasMaxLength(256);
        builder.Property(e => e.DeletedBy).HasMaxLength(256);
    }
}
