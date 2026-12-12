using Dekovino.BuildingBlocks.Abstractions.Privacy;
using Dekovino.Ordering.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Dekovino.Ordering.Infrastructure.Privacy;

/// <summary>"Download my data": orders of a customer (DPDP).</summary>
internal sealed class OrderingPersonalData(OrderingDbContext db) : IPersonalDataSource
{
    public string Section => "orders";

    public async Task<object> ExportAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        var orders = await db.Orders.AsNoTracking().IgnoreQueryFilters().Where(o => o.CustomerUserId == userId).OrderByDescending(o => o.PlacedAtUtc)
            .ToListAsync(cancellationToken).ConfigureAwait(false);
        var carts = await db.Carts.AsNoTracking().IgnoreQueryFilters().Where(c => c.CustomerUserId == userId).ToListAsync(cancellationToken).ConfigureAwait(false);
        return new
        {
            Orders = orders.Select(o => new
            {
                o.Code, o.Status, o.PlacedAtUtc, o.Customer, o.Item, o.Total, o.ConfirmedQuantity, o.DeliveryDays, o.PromoCode, o.DiscountAmount, o.AmountPaid, o.PaymentReference, o.PaidAtUtc,
            }),
            Cart = carts.SelectMany(c => c.Lines).Select(l => new { l.ProductId, l.Finish, l.Quantity, l.AddedAtUtc }),
        };
    }
}
