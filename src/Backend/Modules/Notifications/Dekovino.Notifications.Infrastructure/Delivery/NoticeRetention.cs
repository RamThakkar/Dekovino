using System.ComponentModel.DataAnnotations;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.Notifications.Domain;
using Dekovino.Notifications.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Dekovino.Notifications.Infrastructure.Delivery;

/// <summary>How long old notices are kept, bound from <c>Notifications:Retention</c>.</summary>
public sealed class NoticeRetentionOptions
{
    public const string SectionName = "Notifications:Retention";

    /// <summary>Notices (and their messages) older than this are deleted, unless a message is still waiting to be sent.</summary>
    [Range(7, 3650)]
    public int RetentionDays { get; set; } = 15;

    [Range(100, 100_000)]
    public int BatchSize { get; set; } = 2_000;
}

/// <summary>
/// Deletes old notices in short batches. A notice's messages go with it (cascade).
/// A notice that still has a Pending message is never deleted, so nothing unsent is lost.
/// </summary>
public sealed class NoticeRetention(
    NotificationsDbContext context,
    IClock clock,
    IOptions<NoticeRetentionOptions> options,
    ILogger<NoticeRetention> logger)
{
    private readonly NoticeRetentionOptions _options = options.Value;

    public async Task<int> PurgeExpiredAsync(CancellationToken cancellationToken = default)
    {
        var cutoff = clock.UtcNow.AddDays(-_options.RetentionDays);
        var total = 0;
        while (true)
        {
            cancellationToken.ThrowIfCancellationRequested();
            var deleted = await context.Notices
                .Where(n => n.CreatedAtUtc < cutoff
                    && !context.Deliveries.Any(d => d.NoticeId == n.Id && d.State == DeliveryState.Pending))
                .OrderBy(n => n.CreatedAtUtc)
                .Take(_options.BatchSize)
                .ExecuteDeleteAsync(cancellationToken)
                .ConfigureAwait(false);
            total += deleted;
            if (deleted < _options.BatchSize)
            {
                break;
            }
        }

        logger.LogInformation("Notice retention removed {Deleted} notices older than {Cutoff}.", total, cutoff);
        return total;
    }
}
