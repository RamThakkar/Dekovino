using Dekovino.SuperAdmin.Application.Pincodes;
using FluentValidation;
using Microsoft.Extensions.DependencyInjection;

namespace Dekovino.SuperAdmin.Application.DependencyInjection;

/// <summary>
/// Registers the SuperAdmin application layer: use-case services and all
/// FluentValidation validators defined in this assembly.
/// </summary>
public static class ApplicationServiceCollectionExtensions
{
    public static IServiceCollection AddSuperAdminApplication(this IServiceCollection services)
    {
        services.AddValidatorsFromAssemblyContaining<ApplicationAssemblyMarker>(
            ServiceLifetime.Scoped,
            includeInternalTypes: true);

        services.AddScoped<IPincodeService, PincodeService>();

        return services;
    }
}

/// <summary>Anchor type for assembly scanning (validators, etc.).</summary>
public sealed class ApplicationAssemblyMarker;
