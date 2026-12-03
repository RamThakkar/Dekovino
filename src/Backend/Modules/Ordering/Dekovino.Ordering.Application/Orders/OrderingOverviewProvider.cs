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

/// <summary>Overview metrics: orders awaiting action and overdue orders, plus the oldest overdue ones.</summary>
internal sealed class OrderingOverviewProvider(IReadRepository<Order> orders, IClock clock, IOptions<OrderingOptions> options) : IOverviewProvider
{
    public async Task<OverviewContribution> GetAsync(int attentionLimit, CancellationToken cancellationToken = default)
    {
        var now = clock.UtcNow;
        var overdueQuery = new SearchOrdersQuery(null, null, null, null, null, true, BillingFilter.All, null, 1, Math.Max(attentionLimit, 1));

        var awaiting = await orders.CountAsync(new AwaitingOrdersSpec(), cancellationToken).ConfigureAwait(false);
        var overdue = await orders.CountAsync(new SearchOrdersSpec(overdueQuery, now, options.Value), cancellationToken).ConfigureAwait(false);

        var attention = attentionLimit <= 0
            ? []
            : (await orders.ListAsync(new SearchOrdersSpec(overdueQuery, now, options.Value), cancellationToken).ConfigureAwait(false))
                .Select(o => new AttentionItem("order", o.Id, o.Code, o.Item.ProductName, $"Overdue in {o.Status}", o.StatusChangedAtUtc))
                .ToList();

        return new OverviewContribution(
            [new OverviewMetric("orders-awaiting", "Orders awaiting action", awaiting), new OverviewMetric("orders-overdue", "Overdue orders", overdue)],
            attention);
    }
}
