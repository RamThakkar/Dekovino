using Dekovino.BuildingBlocks.Abstractions.Privacy;
using Dekovino.Engagement.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Dekovino.Engagement.Infrastructure.Privacy;

/// <summary>"Download my data": enquiries and custom designs of a customer (DPDP).</summary>
internal sealed class EngagementPersonalData(EngagementDbContext db) : IPersonalDataSource
{
    public string Section => "enquiries and custom designs";

    public async Task<object> ExportAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        var enquiries = await db.Enquiries.AsNoTracking().IgnoreQueryFilters().Where(e => e.CustomerUserId == userId).OrderByDescending(e => e.RaisedAtUtc)
            .ToListAsync(cancellationToken).ConfigureAwait(false);
        var designs = await db.DesignRequests.AsNoTracking().IgnoreQueryFilters().Where(d => d.CustomerUserId == userId).OrderByDescending(d => d.RaisedAtUtc)
            .ToListAsync(cancellationToken).ConfigureAwait(false);
        return new
        {
            Enquiries = enquiries.Select(e => new { e.Code, e.Subject, e.Question, e.CustomerName, e.CustomerMobile, e.ProductId, e.Status, e.Answer, e.RaisedAtUtc, e.AnsweredAtUtc }),
            CustomDesigns = designs.Select(d => new { d.Code, d.Title, d.Brief, d.CustomerName, d.CustomerMobile, d.Status, d.RaisedAtUtc, d.DeliveredAtUtc, UploadedPhoto = d.ReferenceImageKey is not null, DesignImage = d.ResultImageKey is not null }),
        };
    }
}
