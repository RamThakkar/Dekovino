using Dekovino.Serviceability.Application.Pincodes;
using Dekovino.Serviceability.Contracts;
using FluentValidation;
using Microsoft.Extensions.DependencyInjection;

namespace Dekovino.Serviceability.Application.DependencyInjection;

/// <summary>
/// Registers the Serviceability application layer: use-case services and all
/// FluentValidation validators defined in this assembly.
/// </summary>
public static class ApplicationServiceCollectionExtensions
{
    public static IServiceCollection AddServiceabilityApplication(this IServiceCollection services)
    {
        services.AddValidatorsFromAssemblyContaining<ApplicationAssemblyMarker>(
            ServiceLifetime.Scoped,
            includeInternalTypes: true);

        services.AddScoped<IPincodeService, PincodeService>();
        services.AddScoped<IPincodeDirectory, PincodeDirectory>();

        return services;
    }
}

/// <summary>Anchor type for assembly scanning (validators, etc.).</summary>
public sealed class ApplicationAssemblyMarker;
