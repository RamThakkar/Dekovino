namespace Dekovino.Worker.Services;

/// <summary>
/// Verifies the most recent database backup is present, recent and restorable
/// (see <see cref="RdsBackupVerifier"/>).
/// </summary>
public interface IBackupVerifier
{
    Task<BackupVerificationResult> VerifyLatestAsync(CancellationToken cancellationToken = default);
}

public sealed record BackupVerificationResult(bool Verified, string Detail);
