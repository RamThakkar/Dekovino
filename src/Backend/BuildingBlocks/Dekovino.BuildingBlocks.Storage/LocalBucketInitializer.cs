using Amazon.S3;
using Amazon.S3.Model;
using Amazon.S3.Util;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Dekovino.BuildingBlocks.Storage;

/// <summary>
/// Local development only (registered when <c>Storage:S3:ServiceUrl</c> and
/// <c>CreateBucketIfMissing</c> are set): creates the bucket in the local
/// S3-compatible server so a fresh docker compose stack works without setup.
/// In AWS, Terraform owns the bucket.
/// </summary>
public sealed partial class LocalBucketInitializer : IHostedService
{
    private readonly IAmazonS3 _s3;
    private readonly S3StorageOptions _options;
    private readonly ILogger<LocalBucketInitializer> _logger;

    public LocalBucketInitializer(IAmazonS3 s3, IOptions<S3StorageOptions> options, ILogger<LocalBucketInitializer> logger)
    {
        ArgumentNullException.ThrowIfNull(options);
        _s3 = s3;
        _options = options.Value;
        _logger = logger;
    }

    public async Task StartAsync(CancellationToken cancellationToken)
    {
        try
        {
            if (!await AmazonS3Util.DoesS3BucketExistV2Async(_s3, _options.BucketName).ConfigureAwait(false))
            {
                await _s3.PutBucketAsync(new PutBucketRequest { BucketName = _options.BucketName }, cancellationToken)
                    .ConfigureAwait(false);
                LogCreated(_logger, _options.BucketName);
            }
        }
#pragma warning disable CA1031 // Local convenience only: log and keep starting.
        catch (Exception ex)
#pragma warning restore CA1031
        {
            LogFailed(_logger, ex, _options.BucketName);
        }
    }

    public Task StopAsync(CancellationToken cancellationToken) => Task.CompletedTask;

    [LoggerMessage(Level = LogLevel.Information, Message = "Created local storage bucket {Bucket}.")]
    private static partial void LogCreated(ILogger logger, string bucket);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Could not create local storage bucket {Bucket}; is the local S3 server running?")]
    private static partial void LogFailed(ILogger logger, Exception exception, string bucket);
}
