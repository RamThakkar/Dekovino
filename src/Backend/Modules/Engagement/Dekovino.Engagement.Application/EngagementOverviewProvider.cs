using Dekovino.BuildingBlocks.Abstractions.Overview;
using Dekovino.BuildingBlocks.Abstractions.Persistence;
using Dekovino.Engagement.Application.Designs;
using Dekovino.Engagement.Application.Enquiries;
using Dekovino.Engagement.Domain.Designs;
using Dekovino.Engagement.Domain.Enquiries;

namespace Dekovino.Engagement.Application;

/// <summary>Overview metrics: open enquiries and open design requests, plus the oldest of each.</summary>
internal sealed class EngagementOverviewProvider(IReadRepository<DesignRequest> designs, IReadRepository<Enquiry> enquiries) : IOverviewProvider
{
    public async Task<OverviewContribution> GetAsync(int attentionLimit, CancellationToken cancellationToken = default)
    {
        var openEnquiries = await enquiries.CountAsync(new OpenEnquiriesSpec(), cancellationToken).ConfigureAwait(false);
        var openDesigns = await designs.CountAsync(new OpenDesignRequestsSpec(), cancellationToken).ConfigureAwait(false);

        var attention = new List<AttentionItem>();
        if (attentionLimit > 0)
        {
            foreach (var d in await designs.ListAsync(new OpenDesignRequestsSpec(attentionLimit), cancellationToken).ConfigureAwait(false))
            {
                attention.Add(new AttentionItem("design-request", d.Id, d.Code, d.Title,
                    d.DesignerId is null ? "No designer assigned" : $"Status: {d.Status}", d.StatusChangedAtUtc));
            }

            foreach (var e in await enquiries.ListAsync(new AwaitingEnquiriesSpec(attentionLimit), cancellationToken).ConfigureAwait(false))
            {
                attention.Add(new AttentionItem("enquiry", e.Id, e.Code, e.Subject, "Awaiting client reply", e.RaisedAtUtc));
            }
        }

        return new OverviewContribution(
            [new OverviewMetric("open-enquiries", "Open enquiries", openEnquiries), new OverviewMetric("open-design-requests", "Design requests", openDesigns)],
            attention);
    }
}
