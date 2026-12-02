using System.Diagnostics.Metrics;

namespace Dekovino.BuildingBlocks.Caching;

/// <summary>
/// Cache metrics via System.Diagnostics.Metrics, exported through OpenTelemetry.
/// Tracks hits, misses, errors and operation latency so cache effectiveness and
/// health are observable in CloudWatch.
/// </summary>
public sealed class CacheMetrics
{
    public const string MeterName = "Dekovino.Cache";

    private readonly Counter<long> _hits;
    private readonly Counter<long> _misses;
    private readonly Counter<long> _errors;
    private readonly Histogram<double> _latency;

    public CacheMetrics(IMeterFactory meterFactory)
    {
        var meter = meterFactory.Create(MeterName);
        _hits = meter.CreateCounter<long>("cache.hits", unit: "{operation}");
        _misses = meter.CreateCounter<long>("cache.misses", unit: "{operation}");
        _errors = meter.CreateCounter<long>("cache.errors", unit: "{operation}");
        _latency = meter.CreateHistogram<double>("cache.operation.duration", unit: "ms");
    }

    public void RecordHit() => _hits.Add(1);

    public void RecordMiss() => _misses.Add(1);

    public void RecordError(string operation) =>
        _errors.Add(1, new KeyValuePair<string, object?>("operation", operation));

    public void RecordLatency(double milliseconds, string operation) =>
        _latency.Record(milliseconds, new KeyValuePair<string, object?>("operation", operation));
}
