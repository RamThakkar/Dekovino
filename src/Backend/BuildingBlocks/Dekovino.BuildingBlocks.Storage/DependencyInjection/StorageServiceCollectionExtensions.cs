using Amazon.S3;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Dekovino.BuildingBlocks.Storage.DependencyInjection;

/// <summary>
/// Registers the S3 file storage. The IAmazonS3 client is expected to be
/// registered by the host via AddDefaultAWSOptions/AddAWSService (so credentials
/// come from the ECS task role, never baked in). This call adds that if absent.
/// </summary>
public static class StorageServiceCollectionExtensions
{
    public static IServiceCollection AddPlatformStorage(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        ArgumentNullException.ThrowIfNull(configuration);

        services.AddOptions<S3StorageOptions>()
            .Bind(configuration.GetSection(S3StorageOptions.SectionName))
            .ValidateDataAnnotations()
            .ValidateOnStart();

        // Register the S3 client only if the host hasn't already.
        if (!services.Any(d => d.ServiceType == typeof(IAmazonS3)))
        {
            services.AddDefaultAWSOptions(configuration.GetAWSOptions());
            services.AddAWSService<IAmazonS3>();
        }

        services.AddSingleton<IFileStorageService, S3FileStorageService>();

        return services;
    }
}
