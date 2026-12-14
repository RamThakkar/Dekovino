using Dekovino.BuildingBlocks.Abstractions.Persistence;
using Dekovino.BuildingBlocks.Abstractions.Specifications;
using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.Ordering.Domain.Orders;
using Microsoft.Extensions.Options;

namespace Dekovino.Ordering.Application.Orders;

/// <summary>Confirmed orders whose confirmation is older than the allowed time, in any client's data.</summary>
internal sealed class StaleConfirmationsSpec : Specification<Order>
{
    public StaleConfirmationsSpec(DateTimeOffset cutoff, int take)
    {
        AddCriteria(o => o.Status == OrderStatus.Confirmed && o.StatusChangedAtUtc < cutoff);
        AddOrderBy(o => o.StatusChangedAtUtc);
        ApplyIgnoreQueryFilters();
        ApplyNoTracking();
        ApplyPaging(1, take);
    }
}

/// <summary>
/// The scheduled sweep: a confirmed order not paid within <c>Ordering:ConfirmationValidityDays</c> goes back to
/// the dealer or client to confirm again. Each order is handled in its own client's data, one at a time.
/// </summary>
public sealed class ConfirmationExpiryService
{
    private const int BatchSize = 100;

    private readonly IReadRepository<Order> _orders;
    private readonly OrderService _service;
    private readonly ITenantScope _tenant;
    private readonly IClock _clock;
    private readonly OrderingOptions _options;

    public ConfirmationExpiryService(
        IReadRepository<Order> orders, OrderService service, ITenantScope tenant, IClock clock, IOptions<OrderingOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        _orders = orders;
        _service = service;
        _tenant = tenant;
        _clock = clock;
        _options = options.Value;
    }

    /// <summary>Returns how many orders were sent back for confirmation.</summary>
    public async Task<int> ExpireAsync(CancellationToken cancellationToken = default)
    {
        var cutoff = _clock.UtcNow.AddDays(-_options.ConfirmationValidityDays);
        var stale = await _orders.ListAsync(new StaleConfirmationsSpec(cutoff, BatchSize), cancellationToken).ConfigureAwait(false);
        var expired = 0;
        foreach (var order in stale)
        {
            using (_tenant.Enter(order.TenantId))
            {
                if (await _service.ExpireConfirmationAsync(order.Id, cancellationToken).ConfigureAwait(false))
                {
                    expired++;
                }
            }
        }

        return expired;
    }
}
