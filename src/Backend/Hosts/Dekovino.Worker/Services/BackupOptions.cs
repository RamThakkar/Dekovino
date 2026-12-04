using System.ComponentModel.DataAnnotations;

namespace Dekovino.Worker.Services;

/// <summary>
/// What "a usable backup exists" means for this environment, bound from <c>Backup</c>.
/// </summary>
public sealed class BackupOptions
{
    public const string SectionName = "Backup";

    /// <summary>Off locally (no RDS). Terraform turns it on in AWS.</summary>
    public bool Enabled { get; set; }

    /// <summary>RDS instance identifier to verify (Terraform output <c>rds_instance_id</c>).</summary>
    public string? DbInstanceIdentifier { get; set; }

    /// <summary>The newest available automated snapshot must be younger than this.</summary>
    [Range(1, 24 * 14)]
    public int MaxSnapshotAgeHours { get; set; } = 26;

    /// <summary>Point-in-time restore must reach a moment no older than this.</summary>
    [Range(1, 24 * 60)]
    public int MaxRestoreLagMinutes { get; set; } = 30;
}
