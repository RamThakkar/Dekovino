using System.ComponentModel.DataAnnotations;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Dekovino.BuildingBlocks.Api.ClientLogging;

/// <summary>Settings for the browser log relay, bound from <c>Api:ClientLogs</c>.</summary>
public sealed class ClientLogOptions
{
    public const string SectionName = "Api:ClientLogs";

    public bool Enabled { get; set; } = true;

    /// <summary>Longer messages are cut to this length.</summary>
    [Range(100, 20_000)]
    public int MaxMessageLength { get; set; } = 2000;

    /// <summary>Longer context values (url, source, ids) are cut to this length.</summary>
    [Range(16, 4096)]
    public int MaxFieldLength { get; set; } = 512;

    /// <summary>Longer error details (error name, message and stack) are cut to this length.</summary>
    [Range(256, 32_000)]
    public int MaxDetailsLength { get; set; } = 8000;

    /// <summary>Entries accepted per client IP per minute (own rate-limit policy).</summary>
    [Range(1, 10_000)]
    public int PermitPerMinute { get; set; } = 60;
}

/// <summary>
/// Receives log entries from the browser apps and re-emits them through the
/// server logger, so frontend errors reach CloudWatch next to backend logs.
/// <para>
/// The endpoint is anonymous (errors happen before sign-in), so it is hardened:
/// its own per-IP rate limit, length caps, control characters stripped (no forged
/// log lines), and anonymous callers can log at most Warning so they can't trip
/// error alarms. Signed-in callers can log Error.
/// </para>
/// </summary>
public static class ClientLogEndpoint
{
    public const string Route = "/api/client-logs";
    public const string RateLimitPolicy = "client-logs";
    public const string LoggerCategory = "ClientApp";

    public static IEndpointRouteBuilder MapClientLogIngest(this IEndpointRouteBuilder app)
    {
        ArgumentNullException.ThrowIfNull(app);

        app.MapPost(Route, Ingest)
            .AllowAnonymous()
            .RequireRateLimiting(RateLimitPolicy)
            .WithTags("Diagnostics")
            .WithName("IngestClientLog")
            .Produces(StatusCodes.Status202Accepted)
            .WithSummary("Ingest client-side log entries and relay them to server logs.");

        return app;
    }

    private static IResult Ingest(
        ClientLogEntry entry,
        HttpContext httpContext,
        ILoggerFactory loggerFactory,
        IOptions<ClientLogOptions> options)
    {
        var settings = options.Value;
        if (!settings.Enabled)
        {
            return Results.NotFound();
        }

        var requested = entry.Level?.ToUpperInvariant() switch
        {
            "ERROR" => LogLevel.Error,
            "WARN" or "WARNING" => LogLevel.Warning,
            "INFO" => LogLevel.Information,
            _ => LogLevel.Debug,
        };
        var cap = httpContext.User.Identity?.IsAuthenticated == true ? LogLevel.Error : LogLevel.Warning;
        var level = requested > cap ? cap : requested;

        var logger = loggerFactory.CreateLogger(LoggerCategory);
        if (logger.IsEnabled(level))
        {
            logger.Log(
                level,
                "ClientLog: {ClientMessage} App={ClientApp} Release={ClientRelease} ClientCorrelationId={ClientCorrelationId} ClientTraceId={ClientTraceId} Source={Source} Url={Url} Details={ClientDetails}",
                Clean(entry.Message, settings.MaxMessageLength) ?? "(no message)",
                Clean(entry.Context?.App, settings.MaxFieldLength),
                Clean(entry.Context?.Release, settings.MaxFieldLength),
                Clean(entry.Context?.CorrelationId, settings.MaxFieldLength),
                Clean(entry.Context?.TraceId, settings.MaxFieldLength),
                Clean(entry.Context?.Source, settings.MaxFieldLength),
                Clean(entry.Context?.Url, settings.MaxFieldLength),
                Clean(entry.Context?.Details, settings.MaxDetailsLength, keepLineBreaks: true));
        }

        return Results.Accepted();
    }

    /// <summary>
    /// Strips control characters and truncates. Stacks keep their line breaks, indented, so a
    /// client can't start a line that looks like another log entry.
    /// </summary>
    private static string? Clean(string? value, int maxLength, bool keepLineBreaks = false)
    {
        if (string.IsNullOrEmpty(value))
        {
            return value;
        }

        var cleaned = string.Create(Math.Min(value.Length, maxLength), value, static (span, source) =>
        {
            for (var i = 0; i < span.Length; i++)
            {
                span[i] = char.IsControl(source[i]) ? (source[i] == '\n' ? '\n' : ' ') : source[i];
            }
        });
        return keepLineBreaks ? cleaned.Replace("\n", "\n    ", StringComparison.Ordinal) : cleaned.Replace('\n', ' ');
    }
}

/// <summary>Wire payload for a single client log entry.</summary>
public sealed class ClientLogEntry
{
    [JsonPropertyName("level")]
    public string? Level { get; set; }

    [JsonPropertyName("message")]
    public string? Message { get; set; }

    [JsonPropertyName("timestampUtc")]
    public string? TimestampUtc { get; set; }

    [JsonPropertyName("context")]
    public ClientLogContext? Context { get; set; }
}

public sealed class ClientLogContext
{
    [JsonPropertyName("correlationId")]
    public string? CorrelationId { get; set; }

    [JsonPropertyName("traceId")]
    public string? TraceId { get; set; }

    [JsonPropertyName("source")]
    public string? Source { get; set; }

    [JsonPropertyName("url")]
    public string? Url { get; set; }

    /// <summary>Which web app sent the entry, e.g. <c>super-admin</c>.</summary>
    [JsonPropertyName("app")]
    public string? App { get; set; }

    /// <summary>The app's build or release label.</summary>
    [JsonPropertyName("release")]
    public string? Release { get; set; }

    /// <summary>Error name, message and stack (and the React component stack for render errors).</summary>
    [JsonPropertyName("details")]
    public string? Details { get; set; }
}
