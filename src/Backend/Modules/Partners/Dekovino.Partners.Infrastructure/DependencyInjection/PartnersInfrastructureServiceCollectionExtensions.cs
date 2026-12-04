using Dekovino.BuildingBlocks.Auditing;
using Dekovino.BuildingBlocks.Persistence.EFCore.Configuration;
using Dekovino.BuildingBlocks.Persistence.EFCore.DependencyInjection;
using Dekovino.BuildingBlocks.Persistence.EFCore.HealthChecks;
using Dekovino.Partners.Application;
using Dekovino.Partners.Application.Accounts;
using Dekovino.Partners.Contracts;
using Dekovino.Partners.Infrastructure.Accounts;
using Dekovino.Partners.Infrastructure.Persistence;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Dekovino.Partners.Infrastructure.DependencyInjection;

public static class PartnersInfrastructureServiceCollectionExtensions
{
    /// <summary>Module name for <c>ConnectionStrings:Partners</c> (falls back to <c>Default</c>).</summary>
    public const string ModuleName = "Partners";

    public static IServiceCollection AddPartnersInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        ArgumentNullException.ThrowIfNull(configuration);
        var connectionString = configuration.GetModuleConnectionString(ModuleName);

        services.AddDbContext<PartnersDbContext>((sp, options) =>
        {
            options.UsePlatformSqlServer(connectionString, PartnersDbContext.Schema, configuration);
            options.AddInterceptors(sp.GetRequiredService<AuditSaveChangesInterceptor>());
        });

        services.AddModuleDbContext<PartnersDbContext>(configuration);
        services.AddScoped<IPartnersUnitOfWork, PartnersUnitOfWork>();
        services.AddScoped<IPartnerAccounts, IdentityPartnerAccounts>();
        services.AddScoped<IClientDirectory, ClientDirectory>();
        services.AddScoped<IDealerDirectory, DealerDirectory>();
        services.AddHealthChecks().AddDbContextReadinessCheck<PartnersDbContext>();
        return services;
    }
}
