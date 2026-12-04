using Dekovino.Access.Application;
using Dekovino.Access.Application.Accounts;
using Dekovino.Access.Application.Management;
using Dekovino.Access.Contracts;
using Dekovino.Access.Infrastructure.Accounts;
using Dekovino.Access.Infrastructure.Persistence;
using Dekovino.BuildingBlocks.Auditing;
using Dekovino.BuildingBlocks.Persistence.EFCore.Configuration;
using Dekovino.BuildingBlocks.Persistence.EFCore.DependencyInjection;
using Dekovino.BuildingBlocks.Persistence.EFCore.HealthChecks;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;

namespace Dekovino.Access.Infrastructure.DependencyInjection;

public static class AccessInfrastructureServiceCollectionExtensions
{
    /// <summary>Module name for <c>ConnectionStrings:Access</c> (falls back to <c>Default</c>).</summary>
    public const string ModuleName = "Access";

    public static IServiceCollection AddAccessInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        ArgumentNullException.ThrowIfNull(configuration);
        var connectionString = configuration.GetModuleConnectionString(ModuleName);

        services.AddDbContext<AccessDbContext>((sp, options) =>
        {
            options.UsePlatformSqlServer(connectionString, AccessDbContext.Schema, configuration);
            options.AddInterceptors(sp.GetRequiredService<AuditSaveChangesInterceptor>());
        });

        services.AddModuleDbContext<AccessDbContext>(configuration);
        services.AddScoped<IAccessUnitOfWork, AccessUnitOfWork>();
        services.AddScoped<AccessGrantGuard>();
        services.AddScoped<IAccessManagement, IdentityAccessManagement>();
        services.AddScoped<ConfiguredRoles>();
        services.AddScoped<IRoleSync>(sp => sp.GetRequiredService<ConfiguredRoles>());
        services.AddScoped<IUserAccounts, IdentityUserAccounts>();
        services.AddScoped<IDesignerDirectory, DesignerDirectory>();
        services.AddSingleton<IValidateOptions<AccessOptions>, AccessOptionsValidator>();
        services.AddHealthChecks().AddDbContextReadinessCheck<AccessDbContext>();
        return services;
    }
}
