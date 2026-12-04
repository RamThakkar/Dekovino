using Dekovino.BuildingBlocks.Abstractions.Overview;
using Dekovino.BuildingBlocks.Api.Routing;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Configuration;

namespace Dekovino.BuildingBlocks.Api.Overview;

/// <summary>
/// What one dashboard shows: metric keys in order, and which "needs attention" kinds
/// (e.g. <c>order</c>, <c>enquiry</c>). For the Super Admin overview an empty list shows
/// everything; for the client portal it shows nothing (allow-list only).
/// </summary>
public sealed class OverviewAudienceOptions
{
    public string[] Metrics { get; set; } = [];

    public string[] AttentionKinds { get; set; } = [];
}

/// <summary>Overview settings, bound from <c>Overview</c>.</summary>
public sealed class OverviewOptions
{
    public const string SectionName = "Overview";

    /// <summary>Super Admin overview: metric keys to show, in order. Empty shows every metric.</summary>
    public string[] Metrics { get; set; } = [];

    /// <summary>Client portal "Operations overview".</summary>
    public OverviewAudienceOptions Client { get; set; } = new();

    /// <summary>Designer portal "Work desk".</summary>
    public OverviewAudienceOptions Designer { get; set; } = new();

    /// <summary>Dealer app "Overview".</summary>
    public OverviewAudienceOptions Dealer { get; set; } = new();

    /// <summary>Most "needs attention" items per module.</summary>
    public int AttentionLimit { get; set; } = 5;
}

public sealed record OverviewDto(IReadOnlyList<OverviewMetric> Metrics, IReadOnlyList<AttentionItem> Attention);

/// <summary>
/// Dashboard counts and the "needs attention" list from every module's
/// <see cref="IOverviewProvider"/>. Providers count through the tenant-filtered
/// repositories, so a client caller only ever gets numbers about its own data.
/// </summary>
public static class OverviewEndpoints
{
    /// <summary><c>GET /api/overview</c>: the Super Admin overview.</summary>
    public static IEndpointRouteBuilder MapOverviewEndpoints(this IEndpointRouteBuilder app, string permission)
    {
        ArgumentNullException.ThrowIfNull(app);

        app.MapApiGroup("overview", "Overview").RequireAuthorization(permission)
            .MapGet("/", (IEnumerable<IOverviewProvider> providers, IConfiguration configuration, CancellationToken cancellationToken) =>
                GetAsync(providers, configuration, o => new OverviewAudienceOptions { Metrics = o.Metrics }, emptyShowsAll: true, cancellationToken))
            .WithName("GetOverview").WithSummary("Counts and items that need attention, across modules.");
        return app;
    }

    /// <summary><c>GET /api/client/overview</c>: the client portal's "Operations overview" (own data only).</summary>
    public static IEndpointRouteBuilder MapClientOverviewEndpoints(this IEndpointRouteBuilder app, string permission)
    {
        ArgumentNullException.ThrowIfNull(app);

        app.MapApiGroup("client/overview", "Client portal").RequireAuthorization(permission)
            .MapGet("/", (IEnumerable<IOverviewProvider> providers, IConfiguration configuration, CancellationToken cancellationToken) =>
                GetAsync(providers, configuration, o => o.Client, emptyShowsAll: false, cancellationToken))
            .WithName("GetClientOverview").WithSummary("The company's action queue: counts and the items to act on first (Overview:Client).");
        return app;
    }

    /// <summary><c>GET /api/designer/overview</c>: the designer's work desk (own queue, follow-ups).</summary>
    public static IEndpointRouteBuilder MapDesignerOverviewEndpoints(this IEndpointRouteBuilder app, string permission)
    {
        ArgumentNullException.ThrowIfNull(app);

        app.MapApiGroup("designer/overview", "Designer portal").RequireAuthorization(permission)
            .MapGet("/", (IEnumerable<IOverviewProvider> providers, IConfiguration configuration, CancellationToken cancellationToken) =>
                GetAsync(providers, configuration, o => o.Designer, emptyShowsAll: false, cancellationToken))
            .WithName("GetDesignerOverview").WithSummary("Open requests, ready to return, overdue follow-ups and the priority queue (Overview:Designer).");
        return app;
    }

    /// <summary><c>GET /api/dealer/overview</c>: the dealer's counts and next actions (own orders, active brands).</summary>
    public static IEndpointRouteBuilder MapDealerOverviewEndpoints(this IEndpointRouteBuilder app, string permission)
    {
        ArgumentNullException.ThrowIfNull(app);

        app.MapApiGroup("dealer/overview", "Dealer app").RequireAuthorization(permission)
            .MapGet("/", (IEnumerable<IOverviewProvider> providers, IConfiguration configuration, CancellationToken cancellationToken) =>
                GetAsync(providers, configuration, o => o.Dealer, emptyShowsAll: false, cancellationToken))
            .WithName("GetDealerOverview").WithSummary("Need response, to fulfil, completed, overdue; next actions (Overview:Dealer).");
        return app;
    }

    private static async Task<Ok<OverviewDto>> GetAsync(
        IEnumerable<IOverviewProvider> providers,
        IConfiguration configuration,
        Func<OverviewOptions, OverviewAudienceOptions> audienceOf,
        bool emptyShowsAll,
        CancellationToken cancellationToken)
    {
        var options = configuration.GetSection(OverviewOptions.SectionName).Get<OverviewOptions>() ?? new OverviewOptions();
        var audience = audienceOf(options);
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

        var shown = audience.Metrics.Length == 0 && emptyShowsAll
            ? metrics
            : audience.Metrics.Select(k => metrics.Find(m => string.Equals(m.Key, k, StringComparison.OrdinalIgnoreCase)))
                .OfType<OverviewMetric>().ToList();
        var kinds = audience.AttentionKinds;
        var items = attention.Where(a => (kinds.Length == 0 && emptyShowsAll) || kinds.Contains(a.Kind, StringComparer.OrdinalIgnoreCase));

        return TypedResults.Ok(new OverviewDto(shown, items.OrderBy(a => a.SinceUtc).ToList()));
    }
}
