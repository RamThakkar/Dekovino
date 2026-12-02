using Amazon.S3;
using Amazon.S3.Model;
using Amazon.S3.Transfer;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Dekovino.BuildingBlocks.Storage;

/// <summary>
/// Amazon S3 implementation of <see cref="IFileStorageService"/>. Buckets are
/// private; access is granted only via short-lived presigned URLs. Uploads are
/// validated (content type + size), server-side encrypted, and use the Transfer
/// Utility so large files are multipart-uploaded automatically.
/// </summary>
public sealed class S3FileStorageService : IFileStorageService
{
    private readonly IAmazonS3 _s3;
    private readonly S3StorageOptions _options;
    private readonly ILogger<S3FileStorageService> _logger;

    public S3FileStorageService(
        IAmazonS3 s3,
        IOptions<S3StorageOptions> options,
        ILogger<S3FileStorageService> logger)
    {
        _s3 = s3;
        _options = options.Value;
        _logger = logger;
    }

    public async Task<StoredObject> UploadAsync(
        FileUploadRequest request,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        ValidateContentType(request.ContentType);
        ValidateSize(request.Content);

        var key = ObjectKey.Create(_options.BasePrefix, request.KeyPrefix, request.FileName);

        var transfer = new TransferUtility(_s3);
        var upload = new TransferUtilityUploadRequest
        {
            BucketName = _options.BucketName,
            Key = key,
            InputStream = request.Content,
            ContentType = request.ContentType,
            AutoCloseStream = false,
            PartSize = _options.MultipartThresholdBytes,
            // Private by default — never set public-read.
            CannedACL = S3CannedACL.Private,
            ServerSideEncryptionMethod = ResolveSse(),
        };

        if (_options.ServerSideEncryption == "aws:kms" && _options.KmsKeyId is { Length: > 0 })
        {
            upload.ServerSideEncryptionKeyManagementServiceKeyId = _options.KmsKeyId;
        }

        await transfer.UploadAsync(upload, cancellationToken).ConfigureAwait(false);

        var size = request.Content.CanSeek ? request.Content.Length : -1;
        if (_logger.IsEnabled(LogLevel.Information))
        {
            _logger.LogInformation("Uploaded object {Key} ({Size} bytes).", key, size);
        }

        return new StoredObject(key, size, request.ContentType);
    }

    public async Task<Stream> DownloadAsync(string key, CancellationToken cancellationToken = default)
    {
        var response = await _s3.GetObjectAsync(
            new GetObjectRequest { BucketName = _options.BucketName, Key = Normalize(key) },
            cancellationToken).ConfigureAwait(false);
        return response.ResponseStream;
    }

    public async Task DeleteAsync(string key, CancellationToken cancellationToken = default)
    {
        await _s3.DeleteObjectAsync(
            new DeleteObjectRequest { BucketName = _options.BucketName, Key = Normalize(key) },
            cancellationToken).ConfigureAwait(false);
    }

    public async Task<bool> ExistsAsync(string key, CancellationToken cancellationToken = default)
    {
        try
        {
            await _s3.GetObjectMetadataAsync(
                new GetObjectMetadataRequest { BucketName = _options.BucketName, Key = Normalize(key) },
                cancellationToken).ConfigureAwait(false);
            return true;
        }
        catch (AmazonS3Exception ex) when (ex.StatusCode == System.Net.HttpStatusCode.NotFound)
        {
            return false;
        }
    }

    public Task<Uri> GetPresignedDownloadUrlAsync(
        string key,
        TimeSpan expiresIn,
        CancellationToken cancellationToken = default)
    {
        var request = new GetPreSignedUrlRequest
        {
            BucketName = _options.BucketName,
            Key = Normalize(key),
            Verb = HttpVerb.GET,
            Expires = DateTime.UtcNow.Add(ClampExpiry(expiresIn)),
        };
        return _s3.GetPreSignedURLAsync(request).ContinueWith(
            t => new Uri(t.Result),
            cancellationToken,
            TaskContinuationOptions.OnlyOnRanToCompletion,
            TaskScheduler.Default);
    }

    public Task<Uri> GetPresignedUploadUrlAsync(
        string key,
        string contentType,
        TimeSpan expiresIn,
        CancellationToken cancellationToken = default)
    {
        ValidateContentType(contentType);
        var request = new GetPreSignedUrlRequest
        {
            BucketName = _options.BucketName,
            Key = Normalize(key),
            Verb = HttpVerb.PUT,
            ContentType = contentType,
            Expires = DateTime.UtcNow.Add(ClampExpiry(expiresIn)),
        };
        return _s3.GetPreSignedURLAsync(request).ContinueWith(
            t => new Uri(t.Result),
            cancellationToken,
            TaskContinuationOptions.OnlyOnRanToCompletion,
            TaskScheduler.Default);
    }

    public async IAsyncEnumerable<string> ListExpiredKeysAsync(
        string prefix,
        DateTimeOffset olderThanUtc,
        [System.Runtime.CompilerServices.EnumeratorCancellation] CancellationToken cancellationToken = default)
    {
        var request = new ListObjectsV2Request
        {
            BucketName = _options.BucketName,
            Prefix = Normalize(prefix),
            MaxKeys = 1000,
        };

        ListObjectsV2Response response;
        do
        {
            response = await _s3.ListObjectsV2Async(request, cancellationToken).ConfigureAwait(false);
            foreach (var obj in response.S3Objects)
            {
                if (obj.LastModified is { } lastModified
                    && lastModified.ToUniversalTime() < olderThanUtc.UtcDateTime)
                {
                    yield return obj.Key;
                }
            }
            request.ContinuationToken = response.NextContinuationToken;
        }
        while (response.IsTruncated == true);
    }

    private void ValidateContentType(string contentType)
    {
        if (string.IsNullOrWhiteSpace(contentType) ||
            !_options.AllowedContentTypes.Contains(contentType, StringComparer.OrdinalIgnoreCase))
        {
            throw new FileValidationException($"Content type '{contentType}' is not allowed.");
        }
    }

    private void ValidateSize(Stream content)
    {
        if (content.CanSeek && content.Length > _options.MaxUploadBytes)
        {
            throw new FileValidationException(
                $"File exceeds the maximum allowed size of {_options.MaxUploadBytes} bytes.");
        }
    }

    private ServerSideEncryptionMethod ResolveSse() =>
        _options.ServerSideEncryption == "AES256"
            ? ServerSideEncryptionMethod.AES256
            : ServerSideEncryptionMethod.AWSKMS;

    // Presigned URLs cannot outlive the SigV4 7-day maximum.
    private static TimeSpan ClampExpiry(TimeSpan requested)
    {
        var max = TimeSpan.FromDays(7);
        if (requested <= TimeSpan.Zero)
        {
            return TimeSpan.FromMinutes(5);
        }
        return requested > max ? max : requested;
    }

    private static string Normalize(string key) => key.TrimStart('/');
}
