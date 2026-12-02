namespace Dekovino.Worker.Services;

/// <summary>
/// Dispatches pending notifications (email/SMS/push). The default implementation
/// is a logging stub; wire a real provider (SES/SNS) in Infrastructure when the
/// notification domain is implemented. Returns the number dispatched.
/// </summary>
public interface INotificationDispatcher
{
    Task<int> DispatchPendingAsync(CancellationToken cancellationToken = default);
}

/// <summary>
/// Verifies the most recent database backup is present, recent and restorable.
/// The default implementation is a stub returning a not-configured result; the
/// real implementation queries RDS (DescribeDBSnapshots) in Stage 12+.
/// </summary>
public interface IBackupVerifier
{
    Task<BackupVerificationResult> VerifyLatestAsync(CancellationToken cancellationToken = default);
}

public sealed record BackupVerificationResult(bool Verified, string Detail);
