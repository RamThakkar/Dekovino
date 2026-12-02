using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.BuildingBlocks.Storage;
using Hangfire;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Dekovino.Worker.Jobs;

/// <summary>
/// Deletes temporary S3 objects older than the configured age. Idempotent:
/// re-running simply finds fewer (or no) expired objects.
/// </summary>
[DisableConcurrentExecution(timeoutInSeconds: 600)]
[AutomaticRetry(Attempts = 2, DelaysInSeconds = [60, 300])]
public sealed class TempFileCleanupJob
{
    public const string JobId = "temp-file-cleanup";

    private readonly IFileStorageService _storage;
    private readonly IClock _clock;
    private readonly WorkerOptions _options;
    private readonly ILogger<TempFileCleanupJob> _logger;

    public TempFileCleanupJob(
        IFileStorageService storage,
        IClock clock,
        IOptions<WorkerOptions> options,
        ILogger<TempFileCleanupJob> logger)
    {
        _storage = storage;
        _clock = clock;
        _options = options.Value;
        _logger = logger;
    }

    public async Task ExecuteAsync(CancellationToken cancellationToken)
    {
        var cutoff = _clock.UtcNow.AddHours(-_options.TempFileMaxAgeHours);
        var deleted = 0;

        await foreach (var key in _storage
            .ListExpiredKeysAsync(_options.TempFilePrefix, cutoff, cancellationToken)
            .ConfigureAwait(false))
        {
            await _storage.DeleteAsync(key, cancellationToken).ConfigureAwait(false);
            deleted++;
        }

        _logger.LogInformation(
            "TempFileCleanupJob deleted {Deleted} objects older than {Cutoff} under {Prefix}.",
            deleted, cutoff, _options.TempFilePrefix);
    }
}
