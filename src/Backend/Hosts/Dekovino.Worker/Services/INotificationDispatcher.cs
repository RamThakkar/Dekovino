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
/// Verifies the most recent database backup is present, recent and restorable
/// (see <see cref="RdsBackupVerifier"/>).
/// </summary>
public interface IBackupVerifier
{
    Task<BackupVerificationResult> VerifyLatestAsync(CancellationToken cancellationToken = default);
}

public sealed record BackupVerificationResult(bool Verified, string Detail);
