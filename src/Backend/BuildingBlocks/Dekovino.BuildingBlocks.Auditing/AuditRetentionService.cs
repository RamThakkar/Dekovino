using Dekovino.BuildingBlocks.Abstractions.Time;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Dekovino.BuildingBlocks.Auditing;

/// <summary>
/// Deletes audit records older than the retention window using bounded batches
/// so each delete transaction stays short (avoids long locks / log blowup on
/// large tables). Generic over the DbContext that maps <see cref="AuditEntry"/>.
/// </summary>
public sealed class AuditRetentionService<TContext> : IAuditRetentionService
    where TContext : DbContext
{
    private readonly TContext _context;
    private readonly IClock _clock;
    private readonly AuditOptions _options;
    private readonly ILogger<AuditRetentionService<TContext>> _logger;

    public AuditRetentionService(
        TContext context,
        IClock clock,
        IOptions<AuditOptions> options,
        ILogger<AuditRetentionService<TContext>> logger)
    {
        ArgumentNullException.ThrowIfNull(options);
        _context = context;
        _clock = clock;
        _options = options.Value;
        _logger = logger;
    }

    public async Task<AuditRetentionResult> PurgeExpiredAsync(
        CancellationToken cancellationToken = default)
    {
        var cutoff = _clock.UtcNow.AddDays(-_options.RetentionDays);
        var batchSize = _options.CleanupBatchSize;
        var totalDeleted = 0;
        var batches = 0;

        _logger.LogInformation(
            "Audit retention sweep starting. Cutoff={CutoffUtc} BatchSize={BatchSize}",
            cutoff, batchSize);

        while (true)
        {
            cancellationToken.ThrowIfCancellationRequested();

            // ExecuteDeleteAsync runs a single bulk DELETE on the server; TOP(n)
            // via OrderBy+Take bounds each batch. Oldest first.
            var deleted = await _context.Set<AuditEntry>()
                .Where(a => a.OccurredAtUtc < cutoff)
                .OrderBy(a => a.OccurredAtUtc)
                .Take(batchSize)
                .ExecuteDeleteAsync(cancellationToken)
                .ConfigureAwait(false);

            totalDeleted += deleted;
            batches++;

            if (deleted < batchSize)
            {
                break;
            }
        }

        _logger.LogInformation(
            "Audit retention sweep complete. Deleted={DeletedCount} Batches={Batches} Cutoff={CutoffUtc}",
            totalDeleted, batches, cutoff);

        return new AuditRetentionResult(totalDeleted, cutoff, batches);
    }

    public Task<int> CountExpiredAsync(CancellationToken cancellationToken = default)
    {
        var cutoff = _clock.UtcNow.AddDays(-_options.RetentionDays);
        return _context.Set<AuditEntry>()
            .CountAsync(a => a.OccurredAtUtc < cutoff, cancellationToken);
    }
}
