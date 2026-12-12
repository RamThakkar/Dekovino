using Dekovino.BuildingBlocks.Abstractions.Errors;
using Dekovino.BuildingBlocks.Abstractions.Messaging;
using Dekovino.BuildingBlocks.Abstractions.Persistence;
using Dekovino.BuildingBlocks.Abstractions.Specifications;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.BuildingBlocks.Abstractions.Paging;
using Dekovino.Notifications.Domain;

namespace Dekovino.Notifications.Application.Delivery;

/// <summary>Messages of one channel in a time window, by outcome.</summary>
public sealed record ChannelCountsDto(MessageChannel Channel, int Pending, int Sent, int Failed);

/// <summary>
/// The "did it go out?" overview: counts per channel for the last 24 hours and 7 days, and how many
/// messages are overdue (waiting longer than <see cref="DeliveryMonitor.StuckAfter"/>), which usually
/// means the background worker is stopped or sending is switched off.
/// </summary>
public sealed record DeliverySummaryDto(
    IReadOnlyList<ChannelCountsDto> Last24Hours, IReadOnlyList<ChannelCountsDto> Last7Days, int Overdue, DateTimeOffset? OldestOverdueSinceUtc,
    DateTimeOffset GeneratedAtUtc);

/// <summary>One message in the monitor list. The address is masked: support sees which message, not the full contact detail.</summary>
public sealed record DeliveryItemDto(
    Guid Id, Guid NoticeId, MessageChannel Channel, string Address, DeliveryState State, int Attempts, string? Template, string? LastError,
    DateTimeOffset CreatedAtUtc, DateTimeOffset NextAttemptAtUtc, DateTimeOffset? CompletedAtUtc);

public sealed record DeliveryListQuery(DeliveryState? State, MessageChannel? Channel, bool OverdueOnly, int PageNumber, int PageSize);

internal sealed record DeliveryRow(MessageChannel Channel, DeliveryState State, DateTimeOffset CreatedAtUtc, DateTimeOffset NextAttemptAtUtc);

internal sealed class DeliveriesSinceSpec : Specification<NoticeDelivery, DeliveryRow>
{
    public DeliveriesSinceSpec(DateTimeOffset since)
    {
        AddCriteria(d => d.CreatedAtUtc >= since);
        ApplySelector(d => new DeliveryRow(d.Channel, d.State, d.CreatedAtUtc, d.NextAttemptAtUtc));
        ApplyNoTracking();
    }
}

internal sealed class OverdueDeliveriesSpec : Specification<NoticeDelivery, DeliveryRow>
{
    public OverdueDeliveriesSpec(DateTimeOffset dueBefore)
    {
        AddCriteria(d => d.State == DeliveryState.Pending && d.NextAttemptAtUtc < dueBefore);
        ApplySelector(d => new DeliveryRow(d.Channel, d.State, d.CreatedAtUtc, d.NextAttemptAtUtc));
        ApplyNoTracking();
    }
}

internal sealed class DeliveryListSpec : Specification<NoticeDelivery>
{
    public DeliveryListSpec(DeliveryListQuery query, DateTimeOffset overdueBefore)
    {
        if (query.State is { } state)
        {
            AddCriteria(d => d.State == state);
        }

        if (query.Channel is { } channel)
        {
            AddCriteria(d => d.Channel == channel);
        }

        if (query.OverdueOnly)
        {
            AddCriteria(d => d.State == DeliveryState.Pending && d.NextAttemptAtUtc < overdueBefore);
        }

        AddOrderByDescending(d => d.CreatedAtUtc);
        AddOrderBy(d => d.Id);
        ApplyNoTracking();
        ApplyPaging(query.PageNumber, query.PageSize);
    }
}

/// <summary>Admin's view of the outbox: summary, list of messages (failed, overdue, all) and "Retry" for a failed one.</summary>
public sealed class DeliveryMonitor
{
    /// <summary>A pending message this much past its due time counts as overdue.</summary>
    public static readonly TimeSpan StuckAfter = TimeSpan.FromMinutes(10);

    private readonly IRepository<NoticeDelivery> _deliveries;
    private readonly INotificationsUnitOfWork _unitOfWork;
    private readonly IClock _clock;

    public DeliveryMonitor(IRepository<NoticeDelivery> deliveries, INotificationsUnitOfWork unitOfWork, IClock clock)
    {
        _deliveries = deliveries;
        _unitOfWork = unitOfWork;
        _clock = clock;
    }

    public async Task<DeliverySummaryDto> SummaryAsync(CancellationToken cancellationToken = default)
    {
        var now = _clock.UtcNow;
        var week = await _deliveries.ListAsync(new DeliveriesSinceSpec(now.AddDays(-7)), cancellationToken).ConfigureAwait(false);
        var overdue = await _deliveries.ListAsync(new OverdueDeliveriesSpec(now - StuckAfter), cancellationToken).ConfigureAwait(false);
        var dayStart = now.AddHours(-24);
        return new DeliverySummaryDto(
            Count(week.Where(r => r.CreatedAtUtc >= dayStart)), Count(week), overdue.Count,
            overdue.Count == 0 ? null : overdue.Min(r => r.NextAttemptAtUtc), now);
    }

    public async Task<PagedResult<DeliveryItemDto>> ListAsync(DeliveryListQuery query, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(query);
        var page = await _deliveries.PageAsync(
            new DeliveryListSpec(query, _clock.UtcNow - StuckAfter), query.PageNumber, query.PageSize, cancellationToken).ConfigureAwait(false);
        return new PagedResult<DeliveryItemDto>(page.Items.Select(ToItem).ToList(), page.TotalCount, page.PageNumber, page.PageSize);
    }

    /// <summary>Puts a failed message back in the queue. Unknown id: not found. A message that has not failed is returned unchanged (so a stale click is harmless).</summary>
    public async Task<DeliveryItemDto> RetryAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var delivery = await _deliveries.GetByIdAsync(id, cancellationToken).ConfigureAwait(false)
            ?? throw new NotFoundException($"Message {id} was not found.", "notifications.delivery_not_found");
        if (delivery.State == DeliveryState.Failed)
        {
            delivery.Requeue(_clock.UtcNow);
        }

        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        return ToItem(delivery);
    }

    /// <summary>How many messages gave up (Failed) since the given time; used by the alert watcher.</summary>
    public async Task<int> FailedSinceAsync(DateTimeOffset since, CancellationToken cancellationToken = default) =>
        (await _deliveries.ListAsync(new DeliveriesSinceSpec(since), cancellationToken).ConfigureAwait(false)).Count(r => r.State == DeliveryState.Failed);

    private static List<ChannelCountsDto> Count(IEnumerable<DeliveryRow> rows)
    {
        var list = rows.ToList();
        return Enum.GetValues<MessageChannel>().Select(channel =>
        {
            var of = list.Where(r => r.Channel == channel).ToList();
            return new ChannelCountsDto(
                channel, of.Count(r => r.State == DeliveryState.Pending), of.Count(r => r.State == DeliveryState.Sent), of.Count(r => r.State == DeliveryState.Failed));
        }).ToList();
    }

    private static DeliveryItemDto ToItem(NoticeDelivery d) =>
        new(d.Id, d.NoticeId, d.Channel, Mask(d.Address), d.State, d.Attempts, d.TemplateName, d.LastError, d.CreatedAtUtc, d.NextAttemptAtUtc, d.CompletedAtUtc);

    /// <summary>"asha.rao@example.com" becomes "a•••@example.com"; "+919876543210" becomes "+91•••••3210"; a push token is shortened.</summary>
    internal static string Mask(string address)
    {
        if (string.IsNullOrEmpty(address))
        {
            return string.Empty;
        }

        var at = address.IndexOf('@', StringComparison.Ordinal);
        if (at > 0)
        {
            return address[0] + "•••" + address[at..];
        }

        return address.Length <= 6 ? new string('•', address.Length) : address[..3] + "•••••" + address[^4..];
    }
}
