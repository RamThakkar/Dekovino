using System.ComponentModel.DataAnnotations;

namespace Dekovino.BuildingBlocks.Auditing;

/// <summary>Validated audit configuration. Bound from "Audit".</summary>
public sealed class AuditOptions
{
    public const string SectionName = "Audit";

    /// <summary>Retention window. Records older than this are deleted. Default 10 days.</summary>
    [Range(1, 3650)]
    public int RetentionDays { get; set; } = 10;

    /// <summary>Rows deleted per batch during cleanup (keeps transactions short).</summary>
    [Range(100, 100_000)]
    public int CleanupBatchSize { get; set; } = 5_000;

    /// <summary>
    /// Property names whose values are redacted before being written to the audit
    /// trail (case-insensitive, substring match). Covers common secret/PII fields.
    /// </summary>
    public string[] RedactedProperties { get; set; } =
    [
        "password",
        "passwordhash",
        "token",
        "secret",
        "signingkey",
        "ssn",
        "creditcard",
        "cardnumber",
        "cvv",
    ];

    /// <summary>Placeholder written in place of a redacted value.</summary>
    public string RedactionPlaceholder { get; set; } = "***REDACTED***";
}
