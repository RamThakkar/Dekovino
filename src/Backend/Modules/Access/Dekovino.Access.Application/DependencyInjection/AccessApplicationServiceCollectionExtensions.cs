using Dekovino.Access.Application.Accounts;
using Dekovino.Access.Application.Dashboards;
using Dekovino.Access.Application.Designers;
using Dekovino.Access.Application.Users;
using FluentValidation;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Dekovino.Access.Application.DependencyInjection;

public static class AccessApplicationServiceCollectionExtensions
{
    public static IServiceCollection AddAccessApplication(this IServiceCollection services, IConfiguration configuration)
    {
        ArgumentNullException.ThrowIfNull(configuration);
        services.AddOptions<AccessOptions>().Bind(configuration.GetSection(AccessOptions.SectionName)).ValidateOnStart();
        services.AddValidatorsFromAssemblyContaining<UserManagementService>(ServiceLifetime.Scoped, includeInternalTypes: true);
        services.AddScoped<AccountRules>();
        services.AddScoped<UserManagementService>();
        services.AddScoped<DesignerAccessService>();
        services.AddScoped<DashboardAccessService>();
        return services;
    }
}
