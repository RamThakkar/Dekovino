using System.Linq.Expressions;
using Dekovino.BuildingBlocks.Abstractions.Specifications;
using Dekovino.Ordering.Domain.Orders;

namespace Dekovino.Ordering.Application.Orders;

/// <summary>The order console and the dealer, client and billing lists: one filter per query field, newest first.</summary>
internal sealed class SearchOrdersSpec : Specification<Order>
{
    public SearchOrdersSpec(SearchOrdersQuery query, DateTimeOffset now, OrderingOptions options)
    {
        FilterParties(query);
        FilterStatuses(query);
        FilterAwaiting(query.Awaiting);
        if (query.Overdue is { } overdue)
        {
            var late = Late(now, options);
            AddCriteria(overdue ? late : Expression.Lambda<Func<Order, bool>>(Expression.Not(late.Body), late.Parameters));
        }

        FilterBilling(query.Billing);
        FilterSearch(query.Search);

        AddOrderByDescending(o => o.PlacedAtUtc);
        AddOrderBy(o => o.Id);
        ApplyNoTracking();
        ApplyPaging(query.PageNumber, query.PageSize);
    }

    /// <summary>
    /// Orders past their status's turnaround time (<c>Ordering:TurnaroundHours</c>). A status
    /// without a turnaround is never late. Mirrors <c>Order.IsOverdue</c> so it runs in SQL.
    /// </summary>
    internal static Expression<Func<Order, bool>> Late(DateTimeOffset now, OrderingOptions options)
    {
        // The latest "entered the status" time that is still on time (null = never overdue).
        DateTimeOffset? Cutoff(OrderStatus s) => options.Turnaround(s) is { } limit ? now - limit : null;
        var placed = Cutoff(OrderStatus.Placed);
        var confirmed = Cutoff(OrderStatus.Confirmed);
        var paid = Cutoff(OrderStatus.PaymentDone);
        var shipping = Cutoff(OrderStatus.OutForDelivery);
        return o =>
            (o.Status == OrderStatus.Placed && placed != null && o.StatusChangedAtUtc < placed)
            || (o.Status == OrderStatus.Confirmed && confirmed != null && o.StatusChangedAtUtc < confirmed)
            || (o.Status == OrderStatus.PaymentDone && paid != null && o.StatusChangedAtUtc < paid)
            || (o.Status == OrderStatus.OutForDelivery && shipping != null && o.StatusChangedAtUtc < shipping);
    }

    private void FilterParties(SearchOrdersQuery query)
    {
        if (query.Route is { } route)
        {
            AddCriteria(o => o.Route == route);
        }

        if (query.ClientId is { } clientId)
        {
            AddCriteria(o => o.TenantId == clientId);
        }

        if (query.DealerId is { } dealerId)
        {
            AddCriteria(o => o.DealerId == dealerId);
        }

        // The dealer app: only orders of the brands the dealer has activated.
        if (query.BrandIds is { } brandIds)
        {
            var brands = brandIds.ToList();
            AddCriteria(o => brands.Contains(o.Item.BrandId));
        }
    }

    private void FilterStatuses(SearchOrdersQuery query)
    {
        if (query.Status is { } status)
        {
            AddCriteria(o => o.Status == status);
        }

        if (query.Statuses is { } statuses)
        {
            var any = statuses.ToList();
            AddCriteria(o => any.Contains(o.Status));
        }
    }

    /// <summary>Mirrors <c>Order.Awaiting()</c> so the filter runs in SQL.</summary>
    private void FilterAwaiting(AwaitingParty? awaiting)
    {
        switch (awaiting)
        {
            case AwaitingParty.Dealer:
            case AwaitingParty.Client:
                var fulfiller = awaiting == AwaitingParty.Dealer ? OrderRoute.Dealer : OrderRoute.Direct;
                AddCriteria(o => o.Route == fulfiller && (o.Status == OrderStatus.Placed
                    || (o.Status == OrderStatus.Confirmed && o.Total == null) || o.Status == OrderStatus.PaymentDone));
                break;
            case AwaitingParty.Customer:
                AddCriteria(o => o.Status == OrderStatus.Confirmed && o.Total != null);
                break;
            case AwaitingParty.None:
                AddCriteria(o => o.Status >= OrderStatus.OutForDelivery);
                break;
        }
    }

    private void FilterBilling(BillingFilter billing)
    {
        switch (billing)
        {
            case BillingFilter.QuotesPending:
                AddCriteria(o => o.Total == null);
                break;
            case BillingFilter.PaymentActivity:
                AddCriteria(o => o.Status >= OrderStatus.PaymentDone);
                break;
            case BillingFilter.Paid:
                AddCriteria(o => o.Status >= OrderStatus.PaymentDone);
                break;
            case BillingFilter.AwaitingPayment:
                AddCriteria(o => o.Total != null && o.Status == OrderStatus.Confirmed);
                break;
            case BillingFilter.DueOnDelivery:
            case BillingFilter.Failed:
            case BillingFilter.Cancelled:
                AddCriteria(o => false);
                break;
        }
    }

    private void FilterSearch(string? search)
    {
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            AddCriteria(o => o.Code.Contains(term) || o.Customer.Name.Contains(term)
                || o.Item.ProductName.Contains(term) || o.Item.DesignCode.Contains(term));
        }
    }
}
