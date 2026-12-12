using Dekovino.BuildingBlocks.Abstractions.Privacy;
using Dekovino.Billing.Application;
using Dekovino.Billing.Application.Invoices;
using Dekovino.Billing.Infrastructure.Persistence;
using Dekovino.BuildingBlocks.Auditing;
using Dekovino.BuildingBlocks.Persistence.EFCore.Configuration;
using Dekovino.BuildingBlocks.Persistence.EFCore.DependencyInjection;
using Dekovino.BuildingBlocks.Persistence.EFCore.HealthChecks;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Dekovino.Billing.Infrastructure.DependencyInjection;

public static class BillingInfrastructureServiceCollectionExtensions
{
    /// <summary>Module name for <c>ConnectionStrings:Billing</c> (falls back to <c>Default</c>).</summary>
    public const string ModuleName = "Billing";

    public static IServiceCollection AddBillingInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        ArgumentNullException.ThrowIfNull(configuration);
        var connectionString = configuration.GetModuleConnectionString(ModuleName);

        services.AddDbContext<BillingDbContext>((sp, options) =>
        {
            options.UsePlatformPostgres(connectionString, BillingDbContext.Schema, configuration);
            options.AddInterceptors(sp.GetRequiredService<AuditSaveChangesInterceptor>());
        });

        services.AddModuleDbContext<BillingDbContext>(configuration);
        services.AddScoped<IPersonalDataSource, Privacy.BillingPersonalData>();
        services.AddScoped<IBillingUnitOfWork, BillingUnitOfWork>();
        services.AddScoped<IInvoiceNumbers, InvoiceNumbers>();
        services.AddHealthChecks().AddDbContextReadinessCheck<BillingDbContext>();
        return services;
    }
}
