using Hangfire;
using Microsoft.Extensions.Diagnostics.HealthChecks;

namespace Dekovino.Worker.HealthChecks;

/// <summary>
/// Readiness check: the worker can read its Hangfire job storage and at least one
/// Hangfire server (this process) has registered. Without either, no job runs.
/// </summary>
public sealed class HangfireStorageHealthCheck : IHealthCheck
{
    private readonly JobStorage _storage;

    public HangfireStorageHealthCheck(JobStorage storage) => _storage = storage;

    public Task<HealthCheckResult> CheckHealthAsync(
        HealthCheckContext context,
        CancellationToken cancellationToken = default)
    {
        try
        {
            var servers = _storage.GetMonitoringApi().Servers();
            return Task.FromResult(servers.Count > 0
                ? HealthCheckResult.Healthy($"{servers.Count} Hangfire server(s).")
                : HealthCheckResult.Degraded("Hangfire storage is reachable but no server has registered yet."));
        }
#pragma warning disable CA1031 // A health check reports failures instead of throwing.
        catch (Exception ex)
#pragma warning restore CA1031
        {
            return Task.FromResult(HealthCheckResult.Unhealthy("Hangfire storage is not reachable.", ex));
        }
    }
}
