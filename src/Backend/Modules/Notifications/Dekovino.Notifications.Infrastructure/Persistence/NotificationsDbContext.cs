using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.BuildingBlocks.Persistence.EFCore.Context;
using Dekovino.BuildingBlocks.Persistence.EFCore.UnitOfWork;
using Dekovino.Notifications.Application;
using Dekovino.Notifications.Domain;
using Microsoft.EntityFrameworkCore;

namespace Dekovino.Notifications.Infrastructure.Persistence;

/// <summary>
/// EF Core context for the notification log, schema "notifications". Notices are
/// themselves a log, so they are not copied into the audit trail.
/// </summary>
public sealed class NotificationsDbContext : AuditableDbContext
{
    public const string Schema = "notifications";

    public NotificationsDbContext(DbContextOptions<NotificationsDbContext> options, IClock clock, ICurrentUser currentUser)
        : base(options, clock, currentUser)
    {
    }

    public DbSet<Notice> Notices => Set<Notice>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        ArgumentNullException.ThrowIfNull(modelBuilder);
        modelBuilder.HasDefaultSchema(Schema);
        modelBuilder.Entity<Notice>(b =>
        {
            b.ToTable("Notices");
            b.HasKey(n => n.Id);
            b.Property(n => n.Id).ValueGeneratedNever();
            b.Property(n => n.Kind).HasMaxLength(Notice.KindMaxLength).IsUnicode(false).IsRequired();
            b.Property(n => n.Recipient).HasConversion<string>().HasMaxLength(16).IsUnicode(false);
            b.Property(n => n.RecipientName).HasMaxLength(Notice.NameMaxLength);
            b.Property(n => n.Subject).HasMaxLength(Notice.SubjectMaxLength).IsRequired();
            b.Property(n => n.RelatedType).HasMaxLength(Notice.TypeMaxLength).IsUnicode(false);
            b.Property(n => n.Text).HasMaxLength(Notice.TextMaxLength).IsRequired();
            b.Property(n => n.Delivery).HasConversion<string>().HasMaxLength(16).IsUnicode(false);
            b.Property(n => n.CreatedBy).HasMaxLength(256);
            b.Property(n => n.ModifiedBy).HasMaxLength(256);
            b.HasIndex(n => n.CreatedAtUtc).HasDatabaseName("IX_Notices_Created");
            b.HasIndex(n => new { n.RelatedType, n.RelatedId }).HasDatabaseName("IX_Notices_Related");
            b.Property(n => n.AcknowledgedBy).HasMaxLength(Notice.NameMaxLength);
            // The client portal's list: a client's notices for the client, newest first.
            b.HasIndex(n => new { n.ClientId, n.Recipient, n.CreatedAtUtc }).HasDatabaseName("IX_Notices_Client");
            // "Last reminder sent" lookups.
            b.HasIndex(n => new { n.Kind, n.RelatedId, n.CreatedAtUtc }).HasDatabaseName("IX_Notices_Kind_Related");
        });
        ApplyGlobalConventions(modelBuilder);
        base.OnModelCreating(modelBuilder);
    }
}

internal sealed class NotificationsUnitOfWork(NotificationsDbContext context)
    : EfUnitOfWork<NotificationsDbContext>(context), INotificationsUnitOfWork;
