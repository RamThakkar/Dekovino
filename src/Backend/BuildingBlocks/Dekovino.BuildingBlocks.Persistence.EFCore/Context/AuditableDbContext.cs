using System.Linq.Expressions;
using Dekovino.BuildingBlocks.Abstractions.Entities;
using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Abstractions.Time;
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
    }

    /// <summary>
    /// The tenant the context is scoped to. Pulled from the current user by
    /// default; overridable for background/system contexts.
    /// </summary>
    protected virtual Guid? CurrentTenantId => _currentUser.TenantId;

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

    /// <summary>
    /// Call from a derived context's OnModelCreating AFTER entity configuration
    /// to wire soft-delete and tenant global query filters onto every mapped
    /// entity that implements the corresponding marker interface.
    /// </summary>
    protected void ApplyGlobalConventions(ModelBuilder modelBuilder)
    {
        ArgumentNullException.ThrowIfNull(modelBuilder);

        foreach (var entityType in modelBuilder.Model.GetEntityTypes())
        {
            var clrType = entityType.ClrType;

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
    /// Builds a combined query-filter lambda: (e) =&gt; !e.IsDeleted &amp;&amp; e.TenantId == currentTenant.
    /// Tenant comparison reads the live property so changing scope invalidates the
    /// compiled query appropriately (EF Core captures it as a parameter).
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
            // e.TenantId == this.CurrentTenantId  (null tenant => no tenant restriction)
            var tenantProperty = Expression.Property(parameter, nameof(ITenantOwned.TenantId));

            // Capture 'this' so the filter reads CurrentTenantId at query time.
            Expression<Func<AuditableDbContext, Guid?>> accessor = ctx => ctx.CurrentTenantId;
            var currentTenant = Expression.Invoke(accessor, Expression.Constant(this));

            // (currentTenant == null) || (e.TenantId == currentTenant)
            var noTenantScope = Expression.Equal(currentTenant, Expression.Constant(null, typeof(Guid?)));
            var tenantMatches = Expression.Equal(
                Expression.Convert(tenantProperty, typeof(Guid?)),
                currentTenant);
            var tenantFilter = Expression.OrElse(noTenantScope, tenantMatches);

            body = body is null ? tenantFilter : Expression.AndAlso(body, tenantFilter);
        }

        return body is null ? null : Expression.Lambda(body, parameter);
    }

    private void ApplyAuditAndSoftDelete()
    {
        var now = _clock.UtcNow;
        var user = _currentUser.UserId;

        foreach (var entry in ChangeTracker.Entries())
        {
            StampTenant(entry);
            StampAudit(entry, now, user);
            ConvertDeleteToSoftDelete(entry, now, user);
        }
    }

    private void StampTenant(EntityEntry entry)
    {
        if (entry is { State: EntityState.Added, Entity: ITenantOwned tenantOwned }
            && tenantOwned.TenantId == Guid.Empty
            && CurrentTenantId is { } tenantId)
        {
            tenantOwned.TenantId = tenantId;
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

    private static void ConvertDeleteToSoftDelete(EntityEntry entry, DateTimeOffset now, string? user)
    {
        if (entry is { State: EntityState.Deleted, Entity: ISoftDeletable deletable })
        {
            entry.State = EntityState.Modified;
            deletable.IsDeleted = true;
            deletable.DeletedAtUtc = now;
            deletable.DeletedBy = user;
        }
    }
}
