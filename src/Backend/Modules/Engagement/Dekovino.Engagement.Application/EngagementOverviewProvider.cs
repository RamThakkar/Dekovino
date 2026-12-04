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
/// caller counts only its own), open design requests for platform staff only, and the
/// signed-in designer's own queue (<c>my-open-design-requests</c>,
/// <c>my-designs-ready-to-return</c>; attention kind <c>my-design-request</c>, ready first).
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
        if (currentUser.IsPlatformScope && Guid.TryParse(currentUser.UserId, out var me))
        {
            var mine = await designs.ListAsync(new DesignerRequestsSpec(me, take: attentionLimit > 0 ? 50 : 0), cancellationToken).ConfigureAwait(false);
            metrics.Add(new("my-open-design-requests", "Open requests",
                await designs.CountAsync(new DesignerRequestsSpec(me), cancellationToken).ConfigureAwait(false)));
            metrics.Add(new("my-designs-ready-to-return", "Ready to return",
                await designs.CountAsync(new DesignerRequestsSpec(me, readyOnly: true), cancellationToken).ConfigureAwait(false)));
            if (attentionLimit > 0)
            {
                // The work desk's queue: ready-to-return first, then the newest (the reason tells the app which is which).
                foreach (var d in mine.OrderByDescending(d => d.IsReadyToReturn).ThenByDescending(d => d.RaisedAtUtc).Take(attentionLimit))
                {
                    attention.Add(new AttentionItem("my-design-request", d.Id, d.Code, d.Title,
                        d.IsReadyToReturn ? "Ready to return" : d.Status == DesignRequestStatus.InProgress ? "In progress" : "Not started",
                        d.ResultAttachedAtUtc ?? d.RaisedAtUtc));
                }
            }
        }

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
