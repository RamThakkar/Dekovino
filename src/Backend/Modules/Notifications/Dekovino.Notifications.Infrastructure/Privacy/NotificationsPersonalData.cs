using Dekovino.BuildingBlocks.Abstractions.Privacy;
using Dekovino.Notifications.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Dekovino.Notifications.Infrastructure.Privacy;

/// <summary>"Download my data": messages sent to you of a customer (DPDP).</summary>
internal sealed class NotificationsPersonalData(NotificationsDbContext db) : IPersonalDataSource
{
    public string Section => "messages sent to you";

    public async Task<object> ExportAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        var notices = await db.Notices.AsNoTracking().IgnoreQueryFilters().Where(n => n.RecipientUserId == userId).OrderByDescending(n => n.CreatedAtUtc)
            .ToListAsync(cancellationToken).ConfigureAwait(false);
        return new { Messages = notices.Select(n => new { n.Kind, n.Subject, n.Text, n.CreatedAtUtc }) };
    }
}
