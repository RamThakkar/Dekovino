using System.ComponentModel.DataAnnotations;

namespace Dekovino.BuildingBlocks.Observability;

/// <summary>
/// Telemetry settings, bound from <c>Observability</c>. Every value is
/// configuration so each environment can tune sampling and export without a build.
/// </summary>
public sealed class ObservabilityOptions
{
    public const string SectionName = "Observability";

    /// <summary>Service name on every log, trace and metric (e.g. <c>dekovino-api</c>).</summary>
    [Required]
    public string ServiceName { get; set; } = string.Empty;

    /// <summary>Release version; set by the deployment (image tag). Falls back to the assembly version.</summary>
    public string? ServiceVersion { get; set; }

    /// <summary>OTLP collector endpoint (the ADOT sidecar). Empty disables export.</summary>
    public string? OtlpEndpoint { get; set; }

    /// <summary>Share of new traces to keep, 0 to 1. Child spans follow the parent's decision.</summary>
    [Range(0.0, 1.0)]
    public double TraceSampleRatio { get; set; } = 1.0;

    /// <summary>
    /// Request paths never traced (health probes, client log ingest), matched as path prefixes.
    /// </summary>
    public string[] UntracedPathPrefixes { get; set; } = [];

    /// <summary>
    /// Kept for configuration compatibility. With PostgreSQL, database spans always carry the
    /// statement text with parameter placeholders (never parameter values).
    /// </summary>
    public bool RecordSqlText { get; set; }
}
