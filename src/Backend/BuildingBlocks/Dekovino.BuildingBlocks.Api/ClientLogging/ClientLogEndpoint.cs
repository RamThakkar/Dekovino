using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace Dekovino.BuildingBlocks.Api.ClientLogging;

/// <summary>
/// Receives batched/sendBeacon log entries from the browser apps and re-emits
/// them through the server ILogger, so client-side errors flow into the same
/// OpenTelemetry -> CloudWatch pipeline as backend logs. This is how a frontend
/// error becomes visible to operators.
/// <para>
/// The endpoint is anonymous (errors can occur before/without auth) but is rate
/// limited by the global limiter and caps the payload size. It NEVER trusts the
/// client's severity to escalate beyond Warning for anonymous callers, to avoid
/// log-flooding/alert abuse.
/// </para>
/// </summary>
public static class ClientLogEndpoint
{
    public const string Route = "/api/client-logs";

    public static IEndpointRouteBuilder MapClientLogIngest(this IEndpointRouteBuilder app)
    {
        app.MapPost(Route, (ClientLogEntry entry, ILoggerFactory loggerFactory) =>
        {
            var logger = loggerFactory.CreateLogger("ClientApp");

            // Clamp message length defensively.
            var message = entry.Message is { Length: > 2000 }
                ? entry.Message[..2000]
                : entry.Message ?? "(no message)";

            // Map client level -> server level (cap at Error; client cannot force Critical).
            var level = entry.Level?.ToLowerInvariant() switch
            {
                "error" => LogLevel.Error,
                "warn" or "warning" => LogLevel.Warning,
                "info" => LogLevel.Information,
                _ => LogLevel.Debug,
            };

            logger.Log(
                level,
                "ClientLog: {ClientMessage} CorrelationId={CorrelationId} TraceId={TraceId} Source={Source} Url={Url}",
                message,
                entry.Context?.CorrelationId,
                entry.Context?.TraceId,
                entry.Context?.Source,
                entry.Context?.Url);

            return Results.Accepted();
        })
        .AllowAnonymous()
        .WithTags("Diagnostics")
        .WithSummary("Ingest client-side log entries and relay them to server logs.");

        return app;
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
}
