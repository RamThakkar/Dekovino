using Dekovino.BuildingBlocks.Abstractions.Storage;
using Amazon.Runtime;
using Amazon.S3;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.BuildingBlocks.Storage.Http;
using FluentValidation;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Options;

namespace Dekovino.BuildingBlocks.Storage.DependencyInjection;

/// <summary>
/// Registers S3 file storage, its options and the upload policies. In AWS the S3
/// client uses the regional endpoint and the ECS task role. When
/// <c>Storage:S3:ServiceUrl</c> is set (local RustFS) it targets that endpoint instead.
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

        services.AddOptions<UploadPolicyDictionary>()
            .Bind(configuration.GetSection(UploadPolicyOptions.SectionName))
            .ValidateOnStart();
        services.AddSingleton<IValidateOptions<UploadPolicyDictionary>, UploadPolicyValidator>();

        var s3 = configuration.GetSection(S3StorageOptions.SectionName).Get<S3StorageOptions>() ?? new S3StorageOptions();
        if (!string.IsNullOrWhiteSpace(s3.ServiceUrl))
        {
            services.AddSingleton<IAmazonS3>(_ => CreateCustomEndpointClient(s3, s3.ServiceUrl!));
            if (s3.CreateBucketIfMissing)
            {
                services.AddHostedService<LocalBucketInitializer>();
            }
        }
        else if (!services.Any(d => d.ServiceType == typeof(IAmazonS3)))
        {
            services.AddDefaultAWSOptions(configuration.GetAWSOptions());
            services.AddAWSService<IAmazonS3>();
        }

        services.AddSingleton(sp =>
        {
            var client = sp.GetRequiredService<IAmazonS3>();
            var presigner = !string.IsNullOrWhiteSpace(s3.ServiceUrl) && !string.IsNullOrWhiteSpace(s3.PresignServiceUrl)
                ? CreateCustomEndpointClient(s3, s3.PresignServiceUrl!)
                : client;
            return new S3Clients(client, presigner);
        });

        services.TryAddSingleton<IClock, SystemClock>();
        services.AddSingleton<IFileStorageService, S3FileStorageService>();
        services.AddScoped<IValidator<CreateUploadRequest>, CreateUploadRequestValidator>();

        return services;
    }

    private static AmazonS3Client CreateCustomEndpointClient(S3StorageOptions options, string serviceUrl)
    {
        var config = new AmazonS3Config
        {
            ServiceURL = serviceUrl,
            ForcePathStyle = options.ForcePathStyle,
            AuthenticationRegion = options.SigningRegion,
        };

        return string.IsNullOrEmpty(options.AccessKey) || string.IsNullOrEmpty(options.SecretKey)
            ? new AmazonS3Client(config)
            : new AmazonS3Client(new BasicAWSCredentials(options.AccessKey, options.SecretKey), config);
    }
}
