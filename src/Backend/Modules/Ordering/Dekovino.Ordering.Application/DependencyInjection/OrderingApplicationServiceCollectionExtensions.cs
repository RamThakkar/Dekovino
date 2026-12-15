using Dekovino.Billing.Contracts;
using Dekovino.Ordering.Application.Customers;
using Dekovino.Ordering.Application.Orders;
using Dekovino.Notifications.Contracts;
using Dekovino.Ordering.Domain.Orders;
using FluentValidation;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Dekovino.Ordering.Application.DependencyInjection;

public static class OrderingApplicationServiceCollectionExtensions
{
    public static IServiceCollection AddOrderingApplication(this IServiceCollection services, IConfiguration configuration)
    {
        ArgumentNullException.ThrowIfNull(configuration);
        services.AddOptions<OrderingOptions>()
            .Bind(configuration.GetSection(OrderingOptions.SectionName))
            .Configure(o => o.Currency = configuration["Platform:Currency"] ?? o.Currency)
            .ValidateDataAnnotations()
            // The fulfiller never records payment: only statuses after PaymentDone.
            .Validate(o => o.FulfilmentStatuses.Count > 0 && o.FulfilmentStatuses.TrueForAll(s => Enum.IsDefined(s) && s > OrderStatus.PaymentDone),
                "Ordering:FulfilmentStatuses needs at least one status after PaymentDone (e.g. OutForDelivery, Delivered).")
            .ValidateOnStart();
        services.AddOptions<RequiredNoticeKinds>().Configure<IOptions<OrderingOptions>>((kinds, ordering) =>
        {
            var o = ordering.Value;
            kinds.Add(o.DealerReminderKind, $"{OrderingOptions.SectionName}:{nameof(o.DealerReminderKind)}");
            kinds.Add(o.OrderConfirmedKind, $"{OrderingOptions.SectionName}:{nameof(o.OrderConfirmedKind)}");
            kinds.Add(o.OrderPaidKind, $"{OrderingOptions.SectionName}:{nameof(o.OrderPaidKind)}");
            kinds.Add(o.OrderRequestKind, $"{OrderingOptions.SectionName}:{nameof(o.OrderRequestKind)}");
            kinds.Add(o.DirectOrderRequestKind, $"{OrderingOptions.SectionName}:{nameof(o.DirectOrderRequestKind)}");
            kinds.Add(o.DirectOrderPaidKind, $"{OrderingOptions.SectionName}:{nameof(o.DirectOrderPaidKind)}");
            kinds.Add(o.OrderDispatchedKind, $"{OrderingOptions.SectionName}:{nameof(o.OrderDispatchedKind)}");
            kinds.Add(o.OrderDeliveredKind, $"{OrderingOptions.SectionName}:{nameof(o.OrderDeliveredKind)}");
            kinds.Add(o.PaymentReceivedKind, $"{OrderingOptions.SectionName}:{nameof(o.PaymentReceivedKind)}");
        });
        services.AddValidatorsFromAssemblyContaining<OrderService>(ServiceLifetime.Scoped, includeInternalTypes: true);
        services.AddScoped<OrderService>();
        services.AddScoped<CustomerOrderService>();
        services.AddScoped<CartService>();
        services.AddScoped<ConfirmationExpiryService>();
        services.AddScoped<IPaymentTarget, OrderPaymentTarget>();
        services.AddScoped<Dekovino.BuildingBlocks.Abstractions.Overview.IOverviewProvider, OrderingOverviewProvider>();
        return services;
    }
}
