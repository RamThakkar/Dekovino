using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.BuildingBlocks.Persistence.EFCore.Context;
using Dekovino.BuildingBlocks.Persistence.EFCore.UnitOfWork;
using Dekovino.Notifications.Application;
using Dekovino.Notifications.Domain;
using Microsoft.EntityFrameworkCore;

namespace Dekovino.Notifications.Infrastructure.Persistence;

/// <summary>
/// EF Core context for the notification log, schema "notifications": notices, their
/// deliveries (the outbox) and push devices. Notices are themselves a log, so they are
/// not copied into the audit trail.
/// </summary>
public sealed class NotificationsDbContext : AuditableDbContext
{
    public const string Schema = "notifications";

    public NotificationsDbContext(DbContextOptions<NotificationsDbContext> options, IClock clock, ICurrentUser currentUser)
        : base(options, clock, currentUser)
    {
    }

    public DbSet<Notice> Notices => Set<Notice>();

    public DbSet<NoticeDelivery> Deliveries => Set<NoticeDelivery>();

    public DbSet<PushDevice> PushDevices => Set<PushDevice>();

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
            // A user's own notifications, newest first.
            b.HasIndex(n => new { n.RecipientUserId, n.CreatedAtUtc }).HasDatabaseName("IX_Notices_RecipientUser");
            // "Last reminder sent" lookups.
            b.HasIndex(n => new { n.Kind, n.RelatedId, n.CreatedAtUtc }).HasDatabaseName("IX_Notices_Kind_Related");
        });
        modelBuilder.Entity<NoticeDelivery>(b =>
        {
            b.ToTable("NoticeDeliveries");
            b.HasKey(d => d.Id);
            b.Property(d => d.Id).ValueGeneratedNever();
            b.Property(d => d.Channel).HasConversion<string>().HasMaxLength(16).IsUnicode(false);
            b.Property(d => d.Address).HasMaxLength(NoticeDelivery.AddressMaxLength).IsRequired();
            b.Property(d => d.Subject).HasMaxLength(NoticeDelivery.SubjectMaxLength);
            b.Property(d => d.Body).HasMaxLength(NoticeDelivery.BodyMaxLength).IsRequired();
            b.Property(d => d.TemplateName).HasMaxLength(NoticeDelivery.TemplateMaxLength).IsUnicode(false);
            b.Property(d => d.TemplateLanguage).HasMaxLength(16).IsUnicode(false);
            b.Property(d => d.TemplateParameters).HasMaxLength(NoticeDelivery.BodyMaxLength);
            b.Property(d => d.Data).HasMaxLength(NoticeDelivery.BodyMaxLength);
            b.Property(d => d.State).HasConversion<string>().HasMaxLength(16).IsUnicode(false);
            b.Property(d => d.Provider).HasMaxLength(32).IsUnicode(false);
            b.Property(d => d.ProviderMessageId).HasMaxLength(256);
            b.Property(d => d.LastError).HasMaxLength(NoticeDelivery.ErrorMaxLength);
            b.HasOne<Notice>().WithMany().HasForeignKey(d => d.NoticeId).OnDelete(DeleteBehavior.Cascade);
            b.HasIndex(d => d.NoticeId).HasDatabaseName("IX_NoticeDeliveries_Notice");
            // The dispatcher's claim: due pending rows.
            b.HasIndex(d => new { d.State, d.NextAttemptAtUtc }).HasDatabaseName("IX_NoticeDeliveries_Due");
            b.HasIndex(d => d.LeaseToken).HasDatabaseName("IX_NoticeDeliveries_Lease");
        });
        modelBuilder.Entity<PushDevice>(b =>
        {
            b.ToTable("PushDevices");
            b.HasKey(d => d.Id);
            b.Property(d => d.Id).ValueGeneratedNever();
            b.Property(d => d.Token).HasMaxLength(PushDevice.TokenMaxLength).IsRequired();
            b.Property(d => d.Platform).HasMaxLength(PushDevice.PlatformMaxLength).IsUnicode(false).IsRequired();
            b.HasIndex(d => d.Token).IsUnique().HasDatabaseName("UX_PushDevices_Token");
            b.HasIndex(d => d.UserId).HasDatabaseName("IX_PushDevices_User");
        });
        ApplyGlobalConventions(modelBuilder);
        base.OnModelCreating(modelBuilder);
    }
}

internal sealed class NotificationsUnitOfWork(NotificationsDbContext context)
    : EfUnitOfWork<NotificationsDbContext>(context), INotificationsUnitOfWork;
