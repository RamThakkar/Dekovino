using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.Notifications.Application.Delivery;
using Dekovino.Notifications.Domain;
using Dekovino.Notifications.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace Dekovino.Notifications.Infrastructure.Delivery;

/// <summary>
/// The outbox in PostgreSQL. A claim is one <c>UPDATE … WHERE id IN (SELECT … FOR UPDATE
/// SKIP LOCKED)</c>: rows another instance is claiming are skipped instead of waited for,
/// and each claimed row carries this round's lease token, so every later update is guarded
/// by the token and a stale instance can't overwrite a newer claim.
/// </summary>
internal sealed class DeliveryQueue(NotificationsDbContext db, IClock clock) : IDeliveryQueue
{
    public async Task<IReadOnlyList<NoticeDelivery>> ClaimAsync(int batchSize, TimeSpan lease, CancellationToken cancellationToken = default)
    {
        var entity = db.Model.FindEntityType(typeof(NoticeDelivery))!;
        var table = $"\"{entity.GetSchema() ?? NotificationsDbContext.Schema}\".\"{entity.GetTableName()}\"";
        var token = Guid.NewGuid();
        var now = clock.UtcNow;

        // Identifiers come from the EF model, values are parameters.
#pragma warning disable EF1002
        var claimed = await db.Database.ExecuteSqlRawAsync(
            $"""
            UPDATE {table}
            SET "{nameof(NoticeDelivery.LeaseToken)}" = @token,
                "{nameof(NoticeDelivery.LeaseUntilUtc)}" = @until,
                "{nameof(NoticeDelivery.Attempts)}" = "{nameof(NoticeDelivery.Attempts)}" + 1
            WHERE "{nameof(NoticeDelivery.Id)}" IN (
                SELECT "{nameof(NoticeDelivery.Id)}" FROM {table}
                WHERE "{nameof(NoticeDelivery.State)}" = @pending
                  AND "{nameof(NoticeDelivery.NextAttemptAtUtc)}" <= @now
                  AND ("{nameof(NoticeDelivery.LeaseUntilUtc)}" IS NULL OR "{nameof(NoticeDelivery.LeaseUntilUtc)}" < @now)
                ORDER BY "{nameof(NoticeDelivery.NextAttemptAtUtc)}"
                LIMIT @batch
                FOR UPDATE SKIP LOCKED);
            """,
            [
                new NpgsqlParameter("batch", batchSize),
                new NpgsqlParameter("token", token),
                new NpgsqlParameter("until", now + lease),
                new NpgsqlParameter("pending", nameof(DeliveryState.Pending)),
                new NpgsqlParameter("now", now),
            ],
            cancellationToken).ConfigureAwait(false);
#pragma warning restore EF1002

        return claimed == 0
            ? []
            : await db.Deliveries.AsNoTracking().Where(d => d.LeaseToken == token).ToListAsync(cancellationToken).ConfigureAwait(false);
    }

    public Task MarkSentAsync(NoticeDelivery delivery, string provider, string? providerMessageId, CancellationToken cancellationToken = default)
    {
        var now = clock.UtcNow;
        return Claimed(delivery).ExecuteUpdateAsync(
            s => s.SetProperty(d => d.State, DeliveryState.Sent)
                .SetProperty(d => d.Provider, provider)
                .SetProperty(d => d.ProviderMessageId, providerMessageId)
                .SetProperty(d => d.LastError, (string?)null)
                .SetProperty(d => d.CompletedAtUtc, now)
                .SetProperty(d => d.LeaseToken, (Guid?)null)
                .SetProperty(d => d.LeaseUntilUtc, (DateTimeOffset?)null),
            cancellationToken);
    }

    public Task MarkRetryAsync(NoticeDelivery delivery, string? provider, string error, DateTimeOffset nextAttemptAtUtc, CancellationToken cancellationToken = default) =>
        Claimed(delivery).ExecuteUpdateAsync(
            s => s.SetProperty(d => d.Provider, provider)
                .SetProperty(d => d.LastError, error)
                .SetProperty(d => d.NextAttemptAtUtc, nextAttemptAtUtc)
                .SetProperty(d => d.LeaseToken, (Guid?)null)
                .SetProperty(d => d.LeaseUntilUtc, (DateTimeOffset?)null),
            cancellationToken);

    public Task MarkFailedAsync(NoticeDelivery delivery, string? provider, string error, CancellationToken cancellationToken = default)
    {
        var now = clock.UtcNow;
        return Claimed(delivery).ExecuteUpdateAsync(
            s => s.SetProperty(d => d.State, DeliveryState.Failed)
                .SetProperty(d => d.Provider, provider)
                .SetProperty(d => d.LastError, error)
                .SetProperty(d => d.CompletedAtUtc, now)
                .SetProperty(d => d.LeaseToken, (Guid?)null)
                .SetProperty(d => d.LeaseUntilUtc, (DateTimeOffset?)null),
            cancellationToken);
    }

    public Task RemovePushTokenAsync(string token, CancellationToken cancellationToken = default) =>
        db.PushDevices.Where(d => d.Token == token).ExecuteDeleteAsync(cancellationToken);

    private IQueryable<NoticeDelivery> Claimed(NoticeDelivery delivery)
    {
        ArgumentNullException.ThrowIfNull(delivery);
        var id = delivery.Id;
        var token = delivery.LeaseToken;
        return db.Deliveries.Where(d => d.Id == id && d.LeaseToken == token);
    }
}
