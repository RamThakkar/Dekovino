using Dekovino.BuildingBlocks.Abstractions.Specifications;
using Dekovino.Ordering.Domain.Orders;

namespace Dekovino.Ordering.Application.Orders;

internal sealed class SearchOrdersSpec : Specification<Order>
{
    public SearchOrdersSpec(SearchOrdersQuery query, DateTimeOffset now, OrderingOptions options)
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

        if (query.Status is { } status)
        {
            AddCriteria(o => o.Status == status);
        }

        if (query.Statuses is { } statuses)
        {
            var any = statuses.ToList();
            AddCriteria(o => any.Contains(o.Status));
        }

        // The dealer app: only orders of the brands the dealer has activated.
        if (query.BrandIds is { } brandIds)
        {
            var brands = brandIds.ToList();
            AddCriteria(o => brands.Contains(o.Item.BrandId));
        }

        // Mirrors Order.Awaiting() so the filter runs in SQL.
        switch (query.Awaiting)
        {
            case AwaitingParty.Dealer:
            case AwaitingParty.Client:
                var fulfiller = query.Awaiting == AwaitingParty.Dealer ? OrderRoute.Dealer : OrderRoute.Direct;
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

        if (query.Overdue is { } overdue)
        {
            // Latest "entered status" time that is still on time, per status (null = never overdue).
            DateTimeOffset? Cutoff(OrderStatus s) => options.Turnaround(s) is { } limit ? now - limit : null;
            var placed = Cutoff(OrderStatus.Placed);
            var confirmed = Cutoff(OrderStatus.Confirmed);
            var paid = Cutoff(OrderStatus.PaymentDone);
            var shipping = Cutoff(OrderStatus.OutForDelivery);

            if (overdue)
            {
                AddCriteria(o =>
                    (o.Status == OrderStatus.Placed && placed != null && o.StatusChangedAtUtc < placed)
                    || (o.Status == OrderStatus.Confirmed && confirmed != null && o.StatusChangedAtUtc < confirmed)
                    || (o.Status == OrderStatus.PaymentDone && paid != null && o.StatusChangedAtUtc < paid)
                    || (o.Status == OrderStatus.OutForDelivery && shipping != null && o.StatusChangedAtUtc < shipping));
            }
            else
            {
                AddCriteria(o => !(
                    (o.Status == OrderStatus.Placed && placed != null && o.StatusChangedAtUtc < placed)
                    || (o.Status == OrderStatus.Confirmed && confirmed != null && o.StatusChangedAtUtc < confirmed)
                    || (o.Status == OrderStatus.PaymentDone && paid != null && o.StatusChangedAtUtc < paid)
                    || (o.Status == OrderStatus.OutForDelivery && shipping != null && o.StatusChangedAtUtc < shipping)));
            }
        }

        switch (query.Billing)
        {
            case BillingFilter.QuotesPending:
                AddCriteria(o => o.Total == null);
                break;
            case BillingFilter.PaymentActivity:
                AddCriteria(o => o.Status >= OrderStatus.PaymentDone);
                break;
        }

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = query.Search.Trim();
            AddCriteria(o => o.Code.Contains(term) || o.Customer.Name.Contains(term)
                || o.Item.ProductName.Contains(term) || o.Item.DesignCode.Contains(term));
        }

        AddOrderByDescending(o => o.PlacedAtUtc);
        AddOrderBy(o => o.Id);
        ApplyNoTracking();
        ApplyPaging(query.PageNumber, query.PageSize);
    }
}
