using System.Text.Json;
using Dekovino.BuildingBlocks.Abstractions.Entities;
using Dekovino.BuildingBlocks.Abstractions.Security;
// NOTE: soft-delete detection below reclassifies a Modified+IsDeleted change as a
// Delete audit action, so the audit trail reflects business intent even though
// the AuditableDbContext converts deletes to updates at the SQL level.
using Dekovino.BuildingBlocks.Abstractions.Time;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Options;

namespace Dekovino.BuildingBlocks.Auditing;

/// <summary>
/// EF Core interceptor that captures audit rows from the change tracker and adds
/// them to the SAME DbContext right before SaveChanges. Because they are inserted
/// in the same SaveChanges call, they commit (or roll back) atomically with the
/// business change — satisfying the "write audit transactionally" requirement.
/// <para>
/// Only entities implementing <see cref="IAuditableEntity"/> are audited.
/// Sensitive property values are redacted. The AuditEntry table itself is never
/// audited (to avoid recursion).
/// </para>
/// </summary>
public sealed class AuditSaveChangesInterceptor : SaveChangesInterceptor
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    private readonly ICurrentUser _currentUser;
    private readonly IAuditContext _auditContext;
    private readonly IClock _clock;
    private readonly AuditOptions _options;

    public AuditSaveChangesInterceptor(
        ICurrentUser currentUser,
        IAuditContext auditContext,
        IClock clock,
        IOptions<AuditOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        _currentUser = currentUser;
        _auditContext = auditContext;
        _clock = clock;
        _options = options.Value;
    }

    public override ValueTask<InterceptionResult<int>> SavingChangesAsync(
        DbContextEventData eventData,
        InterceptionResult<int> result,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(eventData);
        var context = eventData.Context;
        if (context is not null)
        {
            AddAuditEntries(context);
        }
        return base.SavingChangesAsync(eventData, result, cancellationToken);
    }

    public override InterceptionResult<int> SavingChanges(
        DbContextEventData eventData,
        InterceptionResult<int> result)
    {
        ArgumentNullException.ThrowIfNull(eventData);
        if (eventData.Context is not null)
        {
            AddAuditEntries(eventData.Context);
        }
        return base.SavingChanges(eventData, result);
    }

    private void AddAuditEntries(DbContext context)
    {
        // Snapshot first: adding AuditEntry rows mutates the change tracker.
        var audited = context.ChangeTracker.Entries()
            .Where(e => e.Entity is IAuditableEntity) // AuditEntry itself is not auditable
            .Where(e => e.State is EntityState.Added or EntityState.Modified or EntityState.Deleted)
            .ToList();

        if (audited.Count == 0)
        {
            return;
        }

        var now = _clock.UtcNow;
        foreach (var entry in audited)
        {
            context.Add(BuildAuditEntry(entry, now));
        }
    }

    private AuditEntry BuildAuditEntry(EntityEntry entry, DateTimeOffset now)
    {
        // Treat a soft-delete (Modified with IsDeleted just set true) as a Delete.
        var isSoftDelete = entry is { State: EntityState.Modified, Entity: ISoftDeletable }
            && entry.Property(nameof(ISoftDeletable.IsDeleted)) is { IsModified: true, CurrentValue: true };

        var action = entry.State switch
        {
            EntityState.Added => AuditAction.Created,
            EntityState.Deleted => AuditAction.Deleted,
            _ when isSoftDelete => AuditAction.Deleted,
            _ => AuditAction.Updated,
        };

        var old = new Dictionary<string, object?>();
        var @new = new Dictionary<string, object?>();

        foreach (var prop in entry.Properties)
        {
            var name = prop.Metadata.Name;
            var redacted = IsRedacted(name);

            switch (entry.State)
            {
                case EntityState.Added:
                    @new[name] = redacted ? _options.RedactionPlaceholder : prop.CurrentValue;
                    break;

                case EntityState.Deleted:
                    old[name] = redacted ? _options.RedactionPlaceholder : prop.OriginalValue;
                    break;

                case EntityState.Modified when prop.IsModified:
                    old[name] = redacted ? _options.RedactionPlaceholder : prop.OriginalValue;
                    @new[name] = redacted ? _options.RedactionPlaceholder : prop.CurrentValue;
                    break;
            }
        }

        return new AuditEntry
        {
            ApplicationName = _auditContext.ApplicationName,
            UserId = _currentUser.UserId,
            Action = action,
            EntityName = entry.Entity.GetType().Name,
            EntityId = ResolveKey(entry),
            OldValues = old.Count > 0 ? JsonSerializer.Serialize(old, JsonOptions) : null,
            NewValues = @new.Count > 0 ? JsonSerializer.Serialize(@new, JsonOptions) : null,
            OccurredAtUtc = now,
            CorrelationId = _auditContext.CorrelationId,
            TenantId = _currentUser.TenantId,
        };
    }

    private bool IsRedacted(string propertyName) =>
        _options.RedactedProperties.Any(r =>
            propertyName.Contains(r, StringComparison.OrdinalIgnoreCase));

    private static string? ResolveKey(EntityEntry entry)
    {
        var key = entry.Metadata.FindPrimaryKey();
        if (key is null)
        {
            return null;
        }
        var values = key.Properties
            .Select(p => entry.Property(p.Name).CurrentValue?.ToString())
            .Where(v => v is not null);
        return string.Join(",", values);
    }
}
