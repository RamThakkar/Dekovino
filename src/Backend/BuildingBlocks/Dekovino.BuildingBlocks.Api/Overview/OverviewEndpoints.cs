using Dekovino.BuildingBlocks.Abstractions.Overview;
using Dekovino.BuildingBlocks.Api.Routing;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Configuration;

namespace Dekovino.BuildingBlocks.Api.Overview;

/// <summary>Overview settings, bound from <c>Overview</c>.</summary>
public sealed class OverviewOptions
{
    public const string SectionName = "Overview";

    /// <summary>Metric keys to show, in order. Empty shows every metric the modules report.</summary>
    public string[] Metrics { get; set; } = [];

    /// <summary>Most "needs attention" items per module.</summary>
    public int AttentionLimit { get; set; } = 5;
}

public sealed record OverviewDto(IReadOnlyList<OverviewMetric> Metrics, IReadOnlyList<AttentionItem> Attention);

/// <summary><c>GET /api/overview</c>: dashboard counts and the "needs attention" list from every module.</summary>
public static class OverviewEndpoints
{
    public static IEndpointRouteBuilder MapOverviewEndpoints(this IEndpointRouteBuilder app, string permission)
    {
        ArgumentNullException.ThrowIfNull(app);

        app.MapApiGroup("overview", "Overview").RequireAuthorization(permission)
            .MapGet("/", GetAsync).WithName("GetOverview").WithSummary("Counts and items that need attention, across modules.");
        return app;
    }

    private static async Task<Ok<OverviewDto>> GetAsync(
        IEnumerable<IOverviewProvider> providers, IConfiguration configuration, CancellationToken cancellationToken)
    {
        var options = configuration.GetSection(OverviewOptions.SectionName).Get<OverviewOptions>() ?? new OverviewOptions();
        var limit = Math.Clamp(options.AttentionLimit, 0, 50);

        var metrics = new List<OverviewMetric>();
        var attention = new List<AttentionItem>();
        foreach (var provider in providers)
        {
            // Sequential: providers share the request's scoped DbContexts.
            var part = await provider.GetAsync(limit, cancellationToken).ConfigureAwait(false);
            metrics.AddRange(part.Metrics);
            attention.AddRange(part.Attention);
        }

        var shown = options.Metrics.Length == 0
            ? metrics
            : options.Metrics.Select(k => metrics.Find(m => string.Equals(m.Key, k, StringComparison.OrdinalIgnoreCase)))
                .OfType<OverviewMetric>().ToList();

        return TypedResults.Ok(new OverviewDto(shown, attention.OrderBy(a => a.SinceUtc).ToList()));
    }
}
