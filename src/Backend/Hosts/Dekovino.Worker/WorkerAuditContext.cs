using System.Diagnostics;
using Dekovino.BuildingBlocks.Auditing;
using Dekovino.BuildingBlocks.Observability;
using Microsoft.Extensions.Options;

namespace Dekovino.Worker;

/// <summary>
/// <see cref="IAuditContext"/> for background jobs: the configured service name and
/// the current trace id, so audit rows written by a job link to its trace.
/// </summary>
public sealed class WorkerAuditContext : IAuditContext
{
    public WorkerAuditContext(IOptions<ObservabilityOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        ApplicationName = options.Value.ServiceName;
    }

    public string ApplicationName { get; }

    public string? CorrelationId => Activity.Current?.TraceId.ToHexString();
}
