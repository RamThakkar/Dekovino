using System.Linq.Expressions;
using Dekovino.BuildingBlocks.Abstractions.Entities;
using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.BuildingBlocks.Persistence.EFCore.Conventions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;
using Microsoft.EntityFrameworkCore.Metadata;

namespace Dekovino.BuildingBlocks.Persistence.EFCore.Context;

/// <summary>
/// Base DbContext for every module database. It centralizes three cross-cutting
/// concerns so individual contexts and entities don't repeat them:
/// <list type="bullet">
///   <item>UTC audit stamping (created/modified) on <see cref="IAuditableEntity"/>.</item>
///   <item>Soft delete: DELETE becomes an UPDATE for <see cref="ISoftDeletable"/>.</item>
///   <item>Global query filters for soft-delete and row-level tenancy.</item>
/// </list>
/// Derived contexts call <see cref="ApplyGlobalConventions"/> from OnModelCreating.
/// </summary>
public abstract class AuditableDbContext : DbContext
{
    private readonly IClock _clock;
    private readonly ICurrentUser _currentUser;

    protected AuditableDbContext(DbContextOptions options, IClock clock, ICurrentUser currentUser)
        : base(options)
    {
        _clock = clock;
        _currentUser = currentUser;

        // Cascade deletes run inside SaveChanges, after soft deletes are converted to
        // updates. Immediate cascading would physically delete a soft-deleted
        // record's owned rows (a dealer's brands and pincodes) as soon as Remove() is called.
        ChangeTracker.CascadeDeleteTiming = CascadeTiming.OnSaveChanges;
    }

    /// <summary>
    /// The tenant the context is scoped to (from the current user). Read by the
    /// tenant query filter at query time, so one model serves every request.
    /// </summary>
    public Guid? CurrentTenantId => _currentUser.TenantId;

    /// <summary>
    /// True when the caller may see and change every tenant's rows (platform
    /// staff, background worker). See <see cref="ICurrentUser.IsPlatformScope"/>.
    /// </summary>
    public bool IsPlatformScope => _currentUser.IsPlatformScope;

    public override Task<int> SaveChangesAsync(CancellationToken cancellationToken = default)
    {
        ApplyAuditAndSoftDelete();
        return base.SaveChangesAsync(cancellationToken);
    }

    public override int SaveChanges()
    {
        ApplyAuditAndSoftDelete();
        return base.SaveChanges();
    }

    /// <summary>Name of the optimistic-concurrency property added to every aggregate root.</summary>
    public const string RowVersionProperty = "RowVersion";

    /// <summary>
    /// Call from a derived context's OnModelCreating AFTER entity configuration.
    /// For every mapped entity it wires:
    /// <list type="bullet">
    ///   <item>soft-delete and tenant global query filters (by marker interface);</item>
    ///   <item>a <c>RowVersion</c> concurrency token on each <see cref="IAggregateRoot"/>,
    ///   unless the configuration already mapped one: PostgreSQL's <c>xmin</c> system column,
    ///   which changes on every update;</item>
    ///   <item>case-insensitive text for string columns (<see cref="CaseInsensitiveText"/>).</item>
    /// </list>
    /// </summary>
    protected void ApplyGlobalConventions(ModelBuilder modelBuilder)
    {
        ArgumentNullException.ThrowIfNull(modelBuilder);
        modelBuilder.UseCaseInsensitiveText();

        foreach (var entityType in modelBuilder.Model.GetEntityTypes().ToList())
        {
            var clrType = entityType.ClrType;

            // Optimistic concurrency: a stale update fails instead of silently
            // overwriting someone else's change (surfaced as HTTP 409). Npgsql maps a uint
            // row version to the xmin system column (no extra column to maintain).
            if (typeof(IAggregateRoot).IsAssignableFrom(clrType)
                && !entityType.IsOwned()
                && entityType.FindProperty(RowVersionProperty) is null)
            {
                modelBuilder.Entity(clrType).Property<uint>(RowVersionProperty).IsRowVersion();
            }

            var isSoftDeletable = typeof(ISoftDeletable).IsAssignableFrom(clrType);
            var isTenantOwned = typeof(ITenantOwned).IsAssignableFrom(clrType);

            if (!isSoftDeletable && !isTenantOwned)
            {
                continue;
            }

            var filter = BuildQueryFilter(clrType, isSoftDeletable, isTenantOwned);
            if (filter is not null)
            {
                modelBuilder.Entity(clrType).HasQueryFilter(filter);
            }
        }
    }

    /// <summary>
    /// Builds the combined filter
    /// <c>e =&gt; !e.IsDeleted &amp;&amp; (this.IsPlatformScope || e.TenantId == this.CurrentTenantId)</c>.
    /// <para>
    /// The filter references properties of this context instance; EF Core turns
    /// them into query parameters evaluated per context, which is the documented
    /// way to build tenant filters. A caller with no tenant and no platform scope
    /// matches nothing (fail closed), because a non-null TenantId never equals null.
    /// </para>
    /// </summary>
    private LambdaExpression? BuildQueryFilter(Type clrType, bool isSoftDeletable, bool isTenantOwned)
    {
        var parameter = Expression.Parameter(clrType, "e");
        Expression? body = null;

        if (isSoftDeletable)
        {
            // !e.IsDeleted
            var isDeleted = Expression.Property(parameter, nameof(ISoftDeletable.IsDeleted));
            body = Expression.Not(isDeleted);
        }

        if (isTenantOwned)
        {
            var context = Expression.Constant(this);
            var platformScope = Expression.Property(context, nameof(IsPlatformScope));
            var currentTenant = Expression.Property(context, nameof(CurrentTenantId));

            // e.TenantId == this.CurrentTenantId
            var tenantProperty = Expression.Property(parameter, nameof(ITenantOwned.TenantId));
            var tenantMatches = Expression.Equal(
                Expression.Convert(tenantProperty, typeof(Guid?)),
                currentTenant);

            var tenantFilter = Expression.OrElse(platformScope, tenantMatches);
            body = body is null ? tenantFilter : Expression.AndAlso(body, tenantFilter);
        }

        return body is null ? null : Expression.Lambda(body, parameter);
    }

    private void ApplyAuditAndSoftDelete()
    {
        var now = _clock.UtcNow;
        var user = _currentUser.UserId;

        var softDeleted = new List<EntityEntry>();
        foreach (var entry in ChangeTracker.Entries().ToList())
        {
            StampTenant(entry);
            StampAudit(entry, now, user);
            if (ConvertDeleteToSoftDelete(entry, now, user))
            {
                softDeleted.Add(entry);
            }
        }

        KeepOwnedRowsOf(softDeleted);
    }

    /// <summary>
    /// A soft-deleted record keeps its owned rows (e.g. a dealer's brands), so
    /// restoring it brings them back. Undoes any delete already cascaded to them.
    /// </summary>
    private void KeepOwnedRowsOf(List<EntityEntry> owners)
    {
        if (owners.Count == 0)
        {
            return;
        }

        foreach (var owned in ChangeTracker.Entries().Where(e => e.State == EntityState.Deleted && e.Metadata.IsOwned()).ToList())
        {
            var ownership = owned.Metadata.FindOwnership();
            if (ownership is null)
            {
                continue;
            }

            var foreignKey = ownership.Properties.Select(p => owned.Property(p.Name).CurrentValue).ToList();
            var belongsToSoftDeleted = owners.Exists(owner =>
                ownership.PrincipalEntityType.IsAssignableFrom(owner.Metadata)
                && ownership.PrincipalKey.Properties.Select(p => owner.Property(p.Name).CurrentValue).SequenceEqual(foreignKey));

            if (belongsToSoftDeleted)
            {
                owned.State = EntityState.Unchanged;
            }
        }
    }

    /// <summary>
    /// Stamps new tenant-owned rows with the caller's tenant and rejects writes to
    /// another tenant's rows. Platform-scope callers must set TenantId explicitly.
    /// </summary>
    private void StampTenant(EntityEntry entry)
    {
        if (entry.Entity is not ITenantOwned tenantOwned
            || entry.State is not (EntityState.Added or EntityState.Modified or EntityState.Deleted))
        {
            return;
        }

        if (entry.State == EntityState.Added && tenantOwned.TenantId == Guid.Empty && CurrentTenantId is { } tenantId)
        {
            tenantOwned.TenantId = tenantId;
        }

        if (IsPlatformScope)
        {
            if (tenantOwned.TenantId == Guid.Empty)
            {
                throw new InvalidOperationException(
                    $"{entry.Entity.GetType().Name} must have a TenantId; platform-scope callers set it explicitly.");
            }

            return;
        }

        if (CurrentTenantId is not { } current || tenantOwned.TenantId != current)
        {
            throw new UnauthorizedAccessException(
                $"Write to {entry.Entity.GetType().Name} rejected: it belongs to a different tenant.");
        }

        if (entry.State == EntityState.Modified
            && entry.Property(nameof(ITenantOwned.TenantId)) is { IsModified: true } tenantChange
            && !Equals(tenantChange.OriginalValue, tenantChange.CurrentValue))
        {
            throw new UnauthorizedAccessException(
                $"Write to {entry.Entity.GetType().Name} rejected: TenantId cannot be changed.");
        }
    }

    private static void StampAudit(EntityEntry entry, DateTimeOffset now, string? user)
    {
        if (entry.Entity is not IAuditableEntity auditable)
        {
            return;
        }

        switch (entry.State)
        {
            case EntityState.Added:
                auditable.CreatedAtUtc = now;
                auditable.CreatedBy = user;
                break;

            case EntityState.Modified:
                auditable.ModifiedAtUtc = now;
                auditable.ModifiedBy = user;
                break;
        }
    }

    private static bool ConvertDeleteToSoftDelete(EntityEntry entry, DateTimeOffset now, string? user)
    {
        if (entry is not { State: EntityState.Deleted, Entity: ISoftDeletable deletable })
        {
            return false;
        }

        entry.State = EntityState.Modified;
        deletable.IsDeleted = true;
        deletable.DeletedAtUtc = now;
        deletable.DeletedBy = user;
        return true;
    }
}
