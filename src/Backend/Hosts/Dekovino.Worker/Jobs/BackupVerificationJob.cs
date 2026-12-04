using Dekovino.Worker.Services;
using Hangfire;
using Microsoft.Extensions.Logging;

namespace Dekovino.Worker.Jobs;

/// <summary>
/// Verifies the latest database backup and logs <see cref="WorkerEvents.Ids.BackupVerificationFailed"/>
/// (a CloudWatch alarm) when it fails.
/// </summary>
[DisableConcurrentExecution(timeoutInSeconds: 600)]
[AutomaticRetry(Attempts = 2)]
public sealed class BackupVerificationJob
{
    public const string JobId = "backup-verification";

    private readonly IBackupVerifier _verifier;
    private readonly ILogger<BackupVerificationJob> _logger;

    public BackupVerificationJob(IBackupVerifier verifier, ILogger<BackupVerificationJob> logger)
    {
        _verifier = verifier;
        _logger = logger;
    }

    public async Task ExecuteAsync(CancellationToken cancellationToken)
    {
        var result = await _verifier.VerifyLatestAsync(cancellationToken).ConfigureAwait(false);
        if (result.Verified)
        {
            _logger.LogInformation("BackupVerificationJob: {Detail}", result.Detail);
        }
        else
        {
            WorkerEvents.BackupVerificationFailed(_logger, result.Detail);
        }
    }
}
