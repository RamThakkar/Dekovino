using Dekovino.BuildingBlocks.Abstractions.Overview;
using Dekovino.BuildingBlocks.Abstractions.Persistence;
using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Abstractions.Specifications;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.Ordering.Domain.Orders;
using Dekovino.Partners.Contracts;
using Microsoft.Extensions.Options;

namespace Dekovino.Ordering.Application.Orders;

internal sealed class AwaitingOrdersSpec : Specification<Order>
{
    public AwaitingOrdersSpec() => AddCriteria(o => o.Status < OrderStatus.OutForDelivery);
}

/// <summary>
/// Overview metrics: orders awaiting action, overdue orders (all, and dealer orders only)
/// and direct orders the client must confirm, plus the oldest overdue orders.
/// A client caller counts only its own orders (tenant filter). A dealer account also gets
/// its own counts (<c>dealer-*</c> metrics, attention kind <c>dealer-order</c>), limited to
/// its activated brands.
/// </summary>
internal sealed class OrderingOverviewProvider(
    IReadRepository<Order> orders, IClock clock, IOptions<OrderingOptions> options, ICurrentUser currentUser, IDealerDirectory dealers)
    : IOverviewProvider
{
    public async Task<OverviewContribution> GetAsync(int attentionLimit, CancellationToken cancellationToken = default)
    {
        var now = clock.UtcNow;
        var take = Math.Max(attentionLimit, 1);
        var overdueQuery = Query(route: null, status: null, overdue: true, take);

        var awaiting = await orders.CountAsync(new AwaitingOrdersSpec(), cancellationToken).ConfigureAwait(false);
        var overdue = await Count(overdueQuery).ConfigureAwait(false);
        var dealerOverdue = await Count(Query(OrderRoute.Dealer, status: null, overdue: true, take)).ConfigureAwait(false);
        var directToConfirm = await Count(Query(OrderRoute.Direct, OrderStatus.Placed, overdue: null, take)).ConfigureAwait(false);

        var attention = attentionLimit <= 0
            ? []
            : (await orders.ListAsync(new SearchOrdersSpec(overdueQuery, now, options.Value), cancellationToken).ConfigureAwait(false))
                .Select(o => new AttentionItem("order", o.Id, o.Code, o.Item.ProductName, $"Overdue in {o.Status}", o.StatusChangedAtUtc))
                .ToList();

        List<OverviewMetric> metrics =
        [
            new("orders-awaiting", "Orders awaiting action", awaiting),
            new("orders-overdue", "Overdue orders", overdue),
            new("dealer-orders-overdue", "Overdue dealer orders", dealerOverdue),
            new("direct-orders-to-confirm", "Direct confirmations", directToConfirm),
        ];

        // The dealer app's overview: only for a signed-in dealer account.
        if (!currentUser.IsPlatformScope && Guid.TryParse(currentUser.UserId, out var userId)
            && await dealers.FindByUserIdAsync(userId, cancellationToken).ConfigureAwait(false) is { } dealer)
        {
            var brands = dealer.ActiveBrandIds ?? [];
            SearchOrdersQuery Mine(bool? late, params OrderStatus[] statuses) =>
                new(OrderRoute.Dealer, null, dealer.Id, null, null, late, BillingFilter.All, null, 1, take, statuses, brands);

            metrics.Add(new("dealer-need-response", "Need response", await Count(Mine(null, OrderStatus.Placed)).ConfigureAwait(false)));
            metrics.Add(new("dealer-to-fulfil", "To fulfil", await Count(Mine(null, OrderStatus.PaymentDone, OrderStatus.OutForDelivery)).ConfigureAwait(false)));
            metrics.Add(new("dealer-completed", "Completed", await Count(Mine(null, OrderStatus.Delivered)).ConfigureAwait(false)));
            metrics.Add(new("dealer-overdue-responses", "Overdue responses", await Count(Mine(true, OrderStatus.Placed)).ConfigureAwait(false)));

            if (attentionLimit > 0)
            {
                foreach (var o in await orders.ListAsync(new SearchOrdersSpec(Mine(true, OrderStatus.Placed), now, options.Value), cancellationToken).ConfigureAwait(false))
                {
                    attention.Add(new AttentionItem("dealer-order", o.Id, o.Code, o.Item.ProductName, "Over TAT: confirm availability", o.StatusChangedAtUtc));
                }

                foreach (var o in await orders.ListAsync(new SearchOrdersSpec(Mine(null, OrderStatus.PaymentDone), now, options.Value), cancellationToken).ConfigureAwait(false))
                {
                    attention.Add(new AttentionItem("dealer-order", o.Id, o.Code, o.Item.ProductName, "Paid: ready to fulfil", o.StatusChangedAtUtc));
                }
            }
        }

        return new OverviewContribution(metrics, attention);

        Task<int> Count(SearchOrdersQuery query) =>
            orders.CountAsync(new SearchOrdersSpec(query, now, options.Value), cancellationToken);
    }

    private static SearchOrdersQuery Query(OrderRoute? route, OrderStatus? status, bool? overdue, int take) =>
        new(route, null, null, status, null, overdue, BillingFilter.All, null, 1, take);
}
