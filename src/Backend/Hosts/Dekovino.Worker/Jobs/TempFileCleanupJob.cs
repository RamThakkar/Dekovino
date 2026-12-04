using Dekovino.BuildingBlocks.Abstractions.Storage;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.BuildingBlocks.Storage;
using Hangfire;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Dekovino.Worker.Jobs;

/// <summary>
/// Deletes uploads that were never committed (older than
/// <c>Storage:S3:TempMaxAgeHours</c>). The bucket lifecycle rule does the same
/// daily; this job keeps local storage tidy and reports the count. Idempotent.
/// </summary>
[DisableConcurrentExecution(timeoutInSeconds: 600)]
[AutomaticRetry(Attempts = 2, DelaysInSeconds = [60, 300])]
public sealed class TempFileCleanupJob
{
    public const string JobId = "temp-file-cleanup";

    private readonly IFileStorageService _storage;
    private readonly IClock _clock;
    private readonly S3StorageOptions _options;
    private readonly ILogger<TempFileCleanupJob> _logger;

    public TempFileCleanupJob(
        IFileStorageService storage,
        IClock clock,
        IOptions<S3StorageOptions> options,
        ILogger<TempFileCleanupJob> logger)
    {
        ArgumentNullException.ThrowIfNull(options);
        _storage = storage;
        _clock = clock;
        _options = options.Value;
        _logger = logger;
    }

    public async Task ExecuteAsync(CancellationToken cancellationToken)
    {
        var cutoff = _clock.UtcNow.AddHours(-_options.TempMaxAgeHours);
        var deleted = 0;

        await foreach (var key in _storage
            .ListExpiredUploadsAsync(cutoff, cancellationToken)
            .ConfigureAwait(false))
        {
            await _storage.DeleteAsync(key, cancellationToken).ConfigureAwait(false);
            deleted++;
        }

        _logger.LogInformation(
            "TempFileCleanupJob deleted {Deleted} objects older than {Cutoff} under {Prefix}.",
            deleted, cutoff, _options.TempPrefix);
    }
}
