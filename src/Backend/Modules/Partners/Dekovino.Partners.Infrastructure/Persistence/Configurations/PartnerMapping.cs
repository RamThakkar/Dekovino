using Dekovino.Partners.Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Dekovino.Partners.Infrastructure.Persistence.Configurations;

/// <summary>Column mapping shared by the client and dealer tables.</summary>
internal static class PartnerMapping
{
    public static void MapPartner<T>(this EntityTypeBuilder<T> builder, string table)
        where T : Partner
    {
        builder.ToTable(table);
        builder.HasKey(p => p.Id);
        builder.Property(p => p.Id).ValueGeneratedNever();

        builder.Property(p => p.Code).HasMaxLength(Partner.CodeMaxLength).IsUnicode(false).IsRequired();
        builder.Property(p => p.Name).HasMaxLength(Partner.NameMaxLength).IsRequired();
        builder.Property(p => p.Email).HasMaxLength(Partner.EmailMaxLength);
        builder.Property(p => p.Gst).HasMaxLength(Partner.GstMaxLength).IsUnicode(false);
        builder.Property(p => p.Status).HasConversion<string>().HasMaxLength(32).IsUnicode(false);
        builder.Property(p => p.IdProofKey).HasMaxLength(Partner.FileKeyMaxLength);
        builder.Property(p => p.CreatedBy).HasMaxLength(256);
        builder.Property(p => p.ModifiedBy).HasMaxLength(256);
        builder.Property(p => p.DeletedBy).HasMaxLength(256);

        builder.HasIndex(p => p.Code).IsUnique().HasDatabaseName($"UX_{table}_Code");
        builder.HasIndex(p => p.UserId).HasDatabaseName($"IX_{table}_UserId");
        builder.HasIndex(p => p.Status).HasDatabaseName($"IX_{table}_Status");
    }
}
