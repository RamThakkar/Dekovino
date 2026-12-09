using Dekovino.Billing.Api.Endpoints;
using Dekovino.Billing.Application.DependencyInjection;
using Dekovino.Billing.Infrastructure.DependencyInjection;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Dekovino.Billing.Api;

/// <summary>Entry point of the Billing module (packages, payments, tax invoices) for the API host.</summary>
public static class BillingModule
{
    public static IServiceCollection AddBillingModule(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddBillingApplication(configuration);
        services.AddBillingInfrastructure(configuration);
        return services;
    }

    public static IEndpointRouteBuilder MapBillingModule(this IEndpointRouteBuilder app)
    {
        app.MapPackageEndpoints();
        app.MapStorePackageEndpoints();
        app.MapPaymentEndpoints();
        app.MapInvoiceEndpoints();
        return app;
    }
}
