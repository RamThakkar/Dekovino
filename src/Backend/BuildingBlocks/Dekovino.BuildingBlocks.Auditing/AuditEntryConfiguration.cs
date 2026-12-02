using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Dekovino.BuildingBlocks.Auditing;

/// <summary>
/// EF mapping for <see cref="AuditEntry"/>. Lives in the shared "audit" schema so
/// ownership of the audit trail is clear and separate from business tables.
/// The timestamp is indexed to make retention deletes and time-range queries fast.
/// </summary>
public sealed class AuditEntryConfiguration : IEntityTypeConfiguration<AuditEntry>
{
    public const string Schema = "audit";
    public const string Table = "AuditEntries";

    private readonly bool _ownsTable;

    /// <param name="ownsTable">
    /// True for the one module context whose migrations create the table. Every
    /// other audited context maps the same table with migrations excluded, so the
    /// audit interceptor can add rows to any module's SaveChanges.
    /// </param>
    public AuditEntryConfiguration(bool ownsTable = true) => _ownsTable = ownsTable;

    public void Configure(EntityTypeBuilder<AuditEntry> builder)
    {
        ArgumentNullException.ThrowIfNull(builder);

        if (_ownsTable)
        {
            builder.ToTable(Table, Schema);
        }
        else
        {
            builder.ToTable(Table, Schema, t => t.ExcludeFromMigrations());
        }

        builder.HasKey(a => a.Id);
        builder.Property(a => a.Id).ValueGeneratedOnAdd();

        builder.Property(a => a.ApplicationName).HasMaxLength(100).IsRequired();
        builder.Property(a => a.UserId).HasMaxLength(256);
        builder.Property(a => a.Action).HasConversion<int>().IsRequired();
        builder.Property(a => a.EntityName).HasMaxLength(256).IsRequired();
        builder.Property(a => a.EntityId).HasMaxLength(256);
        builder.Property(a => a.OldValues); // nvarchar(max)
        builder.Property(a => a.NewValues);
        builder.Property(a => a.OccurredAtUtc).IsRequired();
        builder.Property(a => a.CorrelationId).HasMaxLength(100);

        // Primary index for retention sweeps and time-range reporting.
        builder.HasIndex(a => a.OccurredAtUtc)
            .HasDatabaseName("IX_AuditEntries_OccurredAtUtc");

        // Secondary index for "what happened to this entity" lookups.
        builder.HasIndex(a => new { a.EntityName, a.EntityId })
            .HasDatabaseName("IX_AuditEntries_Entity");
    }
}
