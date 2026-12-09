using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.BuildingBlocks.Auditing;
using Dekovino.BuildingBlocks.Persistence.EFCore.Codes;
using Dekovino.BuildingBlocks.Persistence.EFCore.Context;
using Dekovino.BuildingBlocks.Persistence.EFCore.UnitOfWork;
using Dekovino.Engagement.Application;
using Dekovino.Engagement.Domain.Designs;
using Dekovino.Engagement.Domain.Enquiries;
using Microsoft.EntityFrameworkCore;

namespace Dekovino.Engagement.Infrastructure.Persistence;

/// <summary>EF Core context for design requests (platform-wide) and enquiries (per client), schema "engagement".</summary>
public sealed class EngagementDbContext : AuditableDbContext
{
    public const string Schema = "engagement";

    public EngagementDbContext(DbContextOptions<EngagementDbContext> options, IClock clock, ICurrentUser currentUser)
        : base(options, clock, currentUser)
    {
    }

    public DbSet<DesignRequest> DesignRequests => Set<DesignRequest>();

    public DbSet<Enquiry> Enquiries => Set<Enquiry>();

    public DbSet<RoomScene> RoomScenes => Set<RoomScene>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        ArgumentNullException.ThrowIfNull(modelBuilder);
        modelBuilder.HasDefaultSchema(Schema);

        modelBuilder.Entity<DesignRequest>(b =>
        {
            b.ToTable("DesignRequests");
            b.HasKey(d => d.Id);
            b.Property(d => d.Id).ValueGeneratedNever();
            b.Ignore(d => d.IsOpen);
            b.Ignore(d => d.Hotspots);
            b.Ignore(d => d.Looks);
            b.Ignore(d => d.HasDesign);
            // The room scene: hotspots (designer) and saved looks (customer), JSON.
            b.Property(d => d.HotspotsJson).HasColumnType("text");
            b.Property(d => d.LooksJson).HasColumnType("text");
            b.Property(d => d.Code).HasMaxLength(DesignRequest.CodeMaxLength).IsUnicode(false).IsRequired();
            b.Property(d => d.Title).HasMaxLength(DesignRequest.TitleMaxLength).IsRequired();
            b.Property(d => d.Brief).HasMaxLength(DesignRequest.BriefMaxLength);
            b.Property(d => d.CustomerName).HasMaxLength(DesignRequest.NameMaxLength).IsRequired();
            b.Property(d => d.CustomerMobile).HasMaxLength(20).IsUnicode(false);
            b.Property(d => d.ReferenceImageKey).HasMaxLength(DesignRequest.FileKeyMaxLength);
            b.Property(d => d.ResultImageKey).HasMaxLength(DesignRequest.FileKeyMaxLength);
            b.Property(d => d.Status).HasConversion<string>().HasMaxLength(32).IsUnicode(false);
            b.Property(d => d.CreatedBy).HasMaxLength(256);
            b.Property(d => d.ModifiedBy).HasMaxLength(256);
            // DesignerId (Identity user) and PackageId (Billing) are other modules' ids: no foreign keys.
            b.HasIndex(d => d.Code).IsUnique().HasDatabaseName("UX_DesignRequests_Code");
            b.HasIndex(d => new { d.Status, d.StatusChangedAtUtc }).HasDatabaseName("IX_DesignRequests_Status_Changed");
            b.HasIndex(d => d.DesignerId).HasDatabaseName("IX_DesignRequests_DesignerId");
            b.HasIndex(d => d.CustomerUserId).HasDatabaseName("IX_DesignRequests_CustomerUserId");
        });

        modelBuilder.Entity<Enquiry>(b =>
        {
            b.ToTable("Enquiries");
            b.HasKey(e => e.Id);
            b.Property(e => e.Id).ValueGeneratedNever();
            b.Ignore(e => e.ClientId);
            b.Ignore(e => e.IsOpen);
            b.Property(e => e.Code).HasMaxLength(Enquiry.CodeMaxLength).IsUnicode(false).IsRequired();
            b.Property(e => e.Subject).HasMaxLength(Enquiry.SubjectMaxLength).IsRequired();
            b.Property(e => e.Question).HasMaxLength(Enquiry.TextMaxLength).IsRequired();
            b.Property(e => e.Answer).HasMaxLength(Enquiry.TextMaxLength);
            b.Property(e => e.CustomerName).HasMaxLength(Enquiry.NameMaxLength).IsRequired();
            b.Property(e => e.CustomerMobile).HasMaxLength(20).IsUnicode(false);
            b.Property(e => e.Status).HasConversion<string>().HasMaxLength(32).IsUnicode(false);
            b.Property(e => e.CreatedBy).HasMaxLength(256);
            b.Property(e => e.ModifiedBy).HasMaxLength(256);
            b.HasIndex(e => e.Code).IsUnique().HasDatabaseName("UX_Enquiries_Code");
            b.HasIndex(e => new { e.TenantId, e.Status, e.RaisedAtUtc }).HasDatabaseName("IX_Enquiries_Tenant_Status_Raised");
            b.HasIndex(e => e.CustomerUserId).HasDatabaseName("IX_Enquiries_CustomerUserId");
        });

        // The scene library: sample rooms for every storefront visitor (not tenant-owned).
        modelBuilder.Entity<RoomScene>(b =>
        {
            b.ToTable("RoomScenes");
            b.HasKey(s => s.Id);
            b.Property(s => s.Id).ValueGeneratedNever();
            b.Ignore(s => s.Hotspots);
            b.Property(s => s.HotspotsJson).HasColumnType("text");
            b.Property(s => s.Code).HasMaxLength(RoomScene.CodeMaxLength).IsUnicode(false).IsRequired();
            b.Property(s => s.Name).HasMaxLength(RoomScene.NameMaxLength).IsRequired();
            b.Property(s => s.RoomType).HasMaxLength(RoomScene.RoomTypeMaxLength).IsRequired();
            b.Property(s => s.ImageKey).HasMaxLength(RoomScene.FileKeyMaxLength).IsRequired();
            b.Property(s => s.CreatedBy).HasMaxLength(256);
            b.Property(s => s.ModifiedBy).HasMaxLength(256);
            b.HasIndex(s => s.Code).IsUnique().HasDatabaseName("UX_RoomScenes_Code");
            b.HasIndex(s => new { s.IsPublished, s.RoomType }).HasDatabaseName("IX_RoomScenes_Published_Type");
        });

        modelBuilder.ApplyConfiguration(new AuditEntryConfiguration(ownsTable: false));
        modelBuilder.HasCodeSequence(EngagementCodeKinds.DesignRequest);
        modelBuilder.HasCodeSequence(EngagementCodeKinds.Enquiry);
        modelBuilder.HasCodeSequence(EngagementCodeKinds.RoomScene);
        ApplyGlobalConventions(modelBuilder);
        base.OnModelCreating(modelBuilder);
    }
}

internal sealed class EngagementUnitOfWork(EngagementDbContext context)
    : EfUnitOfWork<EngagementDbContext>(context), IEngagementUnitOfWork;
