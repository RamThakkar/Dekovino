namespace Dekovino.BuildingBlocks.Abstractions.Overview;

/// <summary>A dashboard count, e.g. "Orders awaiting action".</summary>
public sealed record OverviewMetric(string Key, string Label, long Value);

/// <summary>One "needs attention" item linking to a record (e.g. an overdue order).</summary>
public sealed record AttentionItem(string Kind, Guid Id, string Code, string Title, string Reason, DateTimeOffset SinceUtc);

public sealed record OverviewContribution(IReadOnlyList<OverviewMetric> Metrics, IReadOnlyList<AttentionItem> Attention);

/// <summary>
/// Implemented by each module that has something for the Overview screen. The
/// Overview endpoint asks every provider and keeps the metrics configured in
/// <c>Overview:Metrics</c>, so the dashboard is assembled without modules knowing each other.
/// </summary>
public interface IOverviewProvider
{
    Task<OverviewContribution> GetAsync(int attentionLimit, CancellationToken cancellationToken = default);
}
