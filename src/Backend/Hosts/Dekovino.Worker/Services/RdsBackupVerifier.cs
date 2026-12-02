using Amazon.RDS;
using Amazon.RDS.Model;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Microsoft.Extensions.Options;

namespace Dekovino.Worker.Services;

/// <summary>
/// Verifies RDS backups through the RDS API (the worker task role allows
/// <c>rds:DescribeDBInstances</c> and <c>rds:DescribeDBSnapshots</c>):
/// <list type="number">
///   <item>automated backups are on (retention &gt; 0);</item>
///   <item>point-in-time restore reaches a recent moment;</item>
///   <item>the newest available automated snapshot is recent.</item>
/// </list>
/// Thresholds come from <see cref="BackupOptions"/>.
/// </summary>
public sealed class RdsBackupVerifier : IBackupVerifier
{
    private readonly IAmazonRDS _rds;
    private readonly IClock _clock;
    private readonly BackupOptions _options;

    public RdsBackupVerifier(IAmazonRDS rds, IClock clock, IOptions<BackupOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        _rds = rds;
        _clock = clock;
        _options = options.Value;
    }

    public async Task<BackupVerificationResult> VerifyLatestAsync(CancellationToken cancellationToken = default)
    {
        if (!_options.Enabled)
        {
            return new BackupVerificationResult(true, "Backup verification is disabled for this environment.");
        }

        if (string.IsNullOrWhiteSpace(_options.DbInstanceIdentifier))
        {
            return new BackupVerificationResult(false, "Backup:DbInstanceIdentifier is not configured.");
        }

        var now = _clock.UtcNow.UtcDateTime;
        var instanceId = _options.DbInstanceIdentifier;

        var instances = await _rds.DescribeDBInstancesAsync(
            new DescribeDBInstancesRequest { DBInstanceIdentifier = instanceId }, cancellationToken).ConfigureAwait(false);
        var instance = instances.DBInstances?.FirstOrDefault();
        if (instance is null)
        {
            return new BackupVerificationResult(false, $"RDS instance '{instanceId}' was not found.");
        }

        if (instance.BackupRetentionPeriod is not > 0)
        {
            return new BackupVerificationResult(false, $"Automated backups are disabled on '{instanceId}'.");
        }

        DateTime? restorableUntil = instance.LatestRestorableTime;
        if (restorableUntil is null || now - restorableUntil.Value > TimeSpan.FromMinutes(_options.MaxRestoreLagMinutes))
        {
            return new BackupVerificationResult(false,
                $"Point-in-time restore for '{instanceId}' lags: latest restorable time is {restorableUntil:O}.");
        }

        var newest = await NewestAvailableSnapshotAsync(instanceId, cancellationToken).ConfigureAwait(false);
        if (newest is null)
        {
            return new BackupVerificationResult(false, $"No available automated snapshot for '{instanceId}'.");
        }

        var age = now - newest.Value.CreatedUtc;
        if (age > TimeSpan.FromHours(_options.MaxSnapshotAgeHours))
        {
            return new BackupVerificationResult(false,
                $"Newest snapshot '{newest.Value.Id}' is {age.TotalHours:F1}h old (limit {_options.MaxSnapshotAgeHours}h).");
        }

        return new BackupVerificationResult(true,
            $"Snapshot '{newest.Value.Id}' is {age.TotalHours:F1}h old; restorable to {restorableUntil:O}.");
    }

    private async Task<(string Id, DateTime CreatedUtc)?> NewestAvailableSnapshotAsync(
        string instanceId, CancellationToken cancellationToken)
    {
        (string Id, DateTime CreatedUtc)? newest = null;
        string? marker = null;

        do
        {
            var page = await _rds.DescribeDBSnapshotsAsync(new DescribeDBSnapshotsRequest
            {
                DBInstanceIdentifier = instanceId,
                SnapshotType = "automated",
                Marker = marker,
                MaxRecords = 100,
            }, cancellationToken).ConfigureAwait(false);

            foreach (var snapshot in page.DBSnapshots ?? [])
            {
                DateTime? created = snapshot.SnapshotCreateTime;
                if (snapshot.Status == "available" && created is { } createdAt
                    && (newest is null || createdAt > newest.Value.CreatedUtc))
                {
                    newest = (snapshot.DBSnapshotIdentifier, createdAt.ToUniversalTime());
                }
            }

            marker = page.Marker;
        }
        while (!string.IsNullOrEmpty(marker));

        return newest;
    }
}
