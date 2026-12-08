using Dekovino.Serviceability.Domain.Pincodes;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Dekovino.Serviceability.Infrastructure.Persistence.Configurations;

/// <summary>
/// EF Core mapping for <see cref="ServiceablePincode"/>. Defines keys, column
/// facets, indexes and constraints.
/// </summary>
public sealed class ServiceablePincodeConfiguration
    : IEntityTypeConfiguration<ServiceablePincode>
{
    public void Configure(EntityTypeBuilder<ServiceablePincode> builder)
    {
        ArgumentNullException.ThrowIfNull(builder);
        builder.ToTable("ServiceablePincodes");

        builder.HasKey(p => p.Id);

        // Map the backing field for the code (property is read-only).
        builder.Property(p => p.Code)
            .HasColumnName("Code")
            .HasMaxLength(6)
            .IsRequired()
            .IsUnicode(false)
            .IsFixedLength();

        // PincodeValue is a computed value object, not a stored column.
        builder.Ignore(p => p.PincodeValue);

        builder.Property(p => p.Region)
            .HasMaxLength(100)
            .IsRequired();

        builder.Property(p => p.IsServiceable)
            .IsRequired();

        // Audit fields.
        builder.Property(p => p.CreatedAtUtc).IsRequired();
        builder.Property(p => p.CreatedBy).HasMaxLength(256);
        builder.Property(p => p.ModifiedBy).HasMaxLength(256);
        builder.Property(p => p.DeletedBy).HasMaxLength(256);

        // RowVersion (optimistic concurrency) is added by AuditableDbContext's
        // aggregate-root convention; no per-entity mapping needed.

        // Unique code among non-deleted rows (filtered unique index).
        builder.HasIndex(p => p.Code)
            .IsUnique()
            .HasFilter("\"IsDeleted\" = false")
            .HasDatabaseName("UX_ServiceablePincodes_Code_Active");

        builder.HasIndex(p => p.Region)
            .HasDatabaseName("IX_ServiceablePincodes_Region");

        builder.HasIndex(p => p.IsServiceable)
            .HasDatabaseName("IX_ServiceablePincodes_IsServiceable");
    }
}
