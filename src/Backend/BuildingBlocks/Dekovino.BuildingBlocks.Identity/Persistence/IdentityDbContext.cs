using Dekovino.BuildingBlocks.Identity.Entities;
using Dekovino.BuildingBlocks.Persistence.EFCore.Conventions;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace Dekovino.BuildingBlocks.Identity.Persistence;

/// <summary>
/// EF Core context for authentication + RBAC. Lives in the shared "identity"
/// schema. Built on ASP.NET Core Identity (GUID keys) and extended with the
/// permission catalogue, role/user permission grants and refresh tokens.
/// </summary>
public sealed class PlatformIdentityDbContext
    : IdentityDbContext<ApplicationUser, ApplicationRole, Guid,
        IdentityUserClaim<Guid>, ApplicationUserRole, IdentityUserLogin<Guid>,
        IdentityRoleClaim<Guid>, IdentityUserToken<Guid>>
{
    public const string Schema = "identity";

    public PlatformIdentityDbContext(DbContextOptions<PlatformIdentityDbContext> options)
        : base(options)
    {
    }

    public DbSet<Permission> Permissions => Set<Permission>();
    public DbSet<RolePermission> RolePermissions => Set<RolePermission>();
    public DbSet<UserPermission> UserPermissions => Set<UserPermission>();
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();

    protected override void OnModelCreating(ModelBuilder builder)
    {
        ArgumentNullException.ThrowIfNull(builder);
        base.OnModelCreating(builder);
        builder.HasDefaultSchema(Schema);

        builder.Entity<ApplicationUser>(b =>
        {
            b.Property(u => u.FullName).HasMaxLength(200);
            b.Property(u => u.ReferenceId).HasMaxLength(64);
            b.Property(u => u.WhatsAppNumber).HasMaxLength(20).IsUnicode(false);
            b.HasIndex(u => u.TenantId);
            b.HasIndex(u => u.ReferenceId);

            // One account per email (Identity's own index is not unique, and RequireUniqueEmail
            // is off because dealers may have no email). Login looks accounts up by email.
            b.HasIndex(u => u.NormalizedEmail).HasDatabaseName("EmailIndex").IsUnique().HasFilter("\"NormalizedEmail\" IS NOT NULL");
        });

        builder.Entity<ApplicationRole>(b =>
        {
            b.Property(r => r.Description).HasMaxLength(400);
            b.Property(r => r.ModuleArea).HasMaxLength(50);
        });

        builder.Entity<ApplicationUserRole>(b =>
        {
            b.HasOne(ur => ur.Role).WithMany(r => r.UserRoles).HasForeignKey(ur => ur.RoleId).IsRequired();
            b.HasOne(ur => ur.User).WithMany(u => u.UserRoles).HasForeignKey(ur => ur.UserId).IsRequired();
        });

        builder.Entity<Permission>(b =>
        {
            b.HasKey(p => p.Id);
            b.Property(p => p.Id).ValueGeneratedOnAdd();
            b.Property(p => p.Name).HasMaxLength(150).IsRequired();
            b.Property(p => p.ModuleArea).HasMaxLength(50).IsRequired();
            b.Property(p => p.Description).HasMaxLength(400);
            b.HasIndex(p => p.Name).IsUnique();
            b.HasIndex(p => p.ModuleArea);
        });

        builder.Entity<RolePermission>(b =>
        {
            b.HasKey(rp => new { rp.RoleId, rp.PermissionId });
            b.HasOne(rp => rp.Role).WithMany(r => r.RolePermissions).HasForeignKey(rp => rp.RoleId);
            b.HasOne(rp => rp.Permission).WithMany(p => p.RolePermissions).HasForeignKey(rp => rp.PermissionId);
        });

        builder.Entity<UserPermission>(b =>
        {
            b.HasKey(up => new { up.UserId, up.PermissionId });
            b.HasOne(up => up.User).WithMany(u => u.UserPermissions).HasForeignKey(up => up.UserId);
            b.HasOne(up => up.Permission).WithMany().HasForeignKey(up => up.PermissionId);
        });

        builder.Entity<RefreshToken>(b =>
        {
            b.HasKey(t => t.Id);
            b.Property(t => t.Id).ValueGeneratedOnAdd();
            b.Property(t => t.TokenHash).HasMaxLength(128).IsRequired();
            b.HasIndex(t => t.TokenHash).IsUnique();
            b.HasIndex(t => t.UserId);
            b.HasIndex(t => t.FamilyId);
            b.Property(t => t.RevokedReason).HasMaxLength(32);
            b.HasOne(t => t.User).WithMany().HasForeignKey(t => t.UserId);
        });

        // Names, emails and numbers compare and search without letter case (as before on SQL Server).
        builder.UseCaseInsensitiveText();
    }
}
