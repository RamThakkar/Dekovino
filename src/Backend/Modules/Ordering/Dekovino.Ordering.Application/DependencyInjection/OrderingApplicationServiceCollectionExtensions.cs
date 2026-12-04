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
            kinds.Add(ordering.Value.DealerReminderKind, $"{OrderingOptions.SectionName}:{nameof(OrderingOptions.DealerReminderKind)}"));
        services.AddValidatorsFromAssemblyContaining<OrderService>(ServiceLifetime.Scoped, includeInternalTypes: true);
        services.AddScoped<OrderService>();
        services.AddScoped<Dekovino.BuildingBlocks.Abstractions.Overview.IOverviewProvider, OrderingOverviewProvider>();
        return services;
    }
}
