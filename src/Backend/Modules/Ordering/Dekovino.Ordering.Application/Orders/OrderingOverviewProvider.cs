using Dekovino.BuildingBlocks.Abstractions.Overview;
using Dekovino.BuildingBlocks.Abstractions.Persistence;
using Dekovino.BuildingBlocks.Abstractions.Specifications;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.Ordering.Domain.Orders;
using Microsoft.Extensions.Options;

namespace Dekovino.Ordering.Application.Orders;

internal sealed class AwaitingOrdersSpec : Specification<Order>
{
    public AwaitingOrdersSpec() => AddCriteria(o => o.Status < OrderStatus.OutForDelivery);
}

/// <summary>
/// Overview metrics: orders awaiting action, overdue orders (all, and dealer orders only)
/// and direct orders the client must confirm, plus the oldest overdue orders.
/// A client caller counts only its own orders (tenant filter).
/// </summary>
internal sealed class OrderingOverviewProvider(IReadRepository<Order> orders, IClock clock, IOptions<OrderingOptions> options) : IOverviewProvider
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

        return new OverviewContribution(
            [
                new OverviewMetric("orders-awaiting", "Orders awaiting action", awaiting),
                new OverviewMetric("orders-overdue", "Overdue orders", overdue),
                new OverviewMetric("dealer-orders-overdue", "Overdue dealer orders", dealerOverdue),
                new OverviewMetric("direct-orders-to-confirm", "Direct confirmations", directToConfirm),
            ],
            attention);

        Task<int> Count(SearchOrdersQuery query) =>
            orders.CountAsync(new SearchOrdersSpec(query, now, options.Value), cancellationToken);
    }

    private static SearchOrdersQuery Query(OrderRoute? route, OrderStatus? status, bool? overdue, int take) =>
        new(route, null, null, status, null, overdue, BillingFilter.All, null, 1, take);
}
