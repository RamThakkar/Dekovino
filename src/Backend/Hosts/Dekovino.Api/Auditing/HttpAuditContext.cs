using System.Diagnostics;
using Dekovino.BuildingBlocks.Auditing;

namespace Dekovino.Api.Auditing;

/// <summary>
/// Host implementation of <see cref="IAuditContext"/>. The application name is
/// fixed per host; the correlation id is taken from the current Activity (set by
/// the correlation-id middleware / OpenTelemetry), falling back to the trace id.
/// </summary>
public sealed class HttpAuditContext : IAuditContext
{
    public HttpAuditContext(string applicationName)
    {
        ApplicationName = applicationName;
    }

    public string ApplicationName { get; }

    public string? CorrelationId =>
        Activity.Current?.GetBaggageItem("correlation_id")
        ?? Activity.Current?.Id;
}
