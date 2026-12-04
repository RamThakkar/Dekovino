using Dekovino.BuildingBlocks.Abstractions.Overview;
using Dekovino.BuildingBlocks.Abstractions.Persistence;
using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.Engagement.Application.Designs;
using Dekovino.Engagement.Application.Enquiries;
using Dekovino.Engagement.Domain.Designs;
using Dekovino.Engagement.Domain.Enquiries;

namespace Dekovino.Engagement.Application;

/// <summary>
/// Overview metrics: open enquiries and enquiries awaiting the client's reply (a client
/// caller counts only its own), plus open design requests for platform staff only.
/// </summary>
internal sealed class EngagementOverviewProvider(
    IReadRepository<DesignRequest> designs, IReadRepository<Enquiry> enquiries, ICurrentUser currentUser) : IOverviewProvider
{
    public async Task<OverviewContribution> GetAsync(int attentionLimit, CancellationToken cancellationToken = default)
    {
        var metrics = new List<OverviewMetric>
        {
            new("open-enquiries", "Open enquiries", await enquiries.CountAsync(new OpenEnquiriesSpec(), cancellationToken).ConfigureAwait(false)),
            new("enquiries-awaiting-reply", "Enquiries awaiting reply",
                await enquiries.CountAsync(new AwaitingEnquiriesSpec(), cancellationToken).ConfigureAwait(false)),
        };

        var attention = new List<AttentionItem>();
        if (attentionLimit > 0)
        {
            foreach (var e in await enquiries.ListAsync(new AwaitingEnquiriesSpec(attentionLimit), cancellationToken).ConfigureAwait(false))
            {
                attention.Add(new AttentionItem("enquiry", e.Id, e.Code, e.Subject, "Awaiting client reply", e.RaisedAtUtc));
            }
        }

        // Design requests are not tenant-owned rows, so only platform staff may see them.
        if (currentUser.IsPlatformScope)
        {
            metrics.Add(new("open-design-requests", "Design requests",
                await designs.CountAsync(new OpenDesignRequestsSpec(), cancellationToken).ConfigureAwait(false)));
            if (attentionLimit > 0)
            {
                foreach (var d in await designs.ListAsync(new OpenDesignRequestsSpec(attentionLimit), cancellationToken).ConfigureAwait(false))
                {
                    attention.Add(new AttentionItem("design-request", d.Id, d.Code, d.Title,
                        d.DesignerId is null ? "No designer assigned" : $"Status: {d.Status}", d.StatusChangedAtUtc));
                }
            }
        }

        return new OverviewContribution(metrics, attention);
    }
}
