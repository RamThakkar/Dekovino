using Dekovino.BuildingBlocks.Abstractions.Storage;
using System.Net;
using Amazon.S3;
using Amazon.S3.Model;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Dekovino.BuildingBlocks.Storage;

/// <summary>
/// Amazon S3 implementation of <see cref="IFileStorageService"/> (also works with
/// S3-compatible storage locally). Every limit, prefix and expiry comes from
/// <see cref="S3StorageOptions"/> and the per-purpose <see cref="UploadPolicyOptions"/>.
/// <para>
/// Presigned URLs are signed locally (no network call) by <see cref="S3Clients.Presigner"/>.
/// Key layout: <c>{tmp}/{purpose}/{owner}/{id}.ext</c> for uploads awaiting commit,
/// <c>{public|private}/{folder}/{yyyy}/{MM}/{id}.ext</c> for committed files.
/// </para>
/// </summary>
public sealed partial class S3FileStorageService : IFileStorageService
{
    private const string OriginalNameMetadata = "original-name";

    private readonly IAmazonS3 _s3;
    private readonly IAmazonS3 _presigner;
    private readonly IClock _clock;
    private readonly S3StorageOptions _options;
    private readonly UploadPolicyDictionary _policies;
    private readonly ILogger<S3FileStorageService> _logger;
    private readonly Protocol _protocol;

    public S3FileStorageService(
        S3Clients clients,
        IClock clock,
        IOptions<S3StorageOptions> options,
        IOptions<UploadPolicyDictionary> policies,
        ILogger<S3FileStorageService> logger)
    {
        ArgumentNullException.ThrowIfNull(options);
        ArgumentNullException.ThrowIfNull(policies);
        ArgumentNullException.ThrowIfNull(clients);
        _s3 = clients.Client;
        _presigner = clients.Presigner;
        _clock = clock;
        _options = options.Value;
        _policies = policies.Value;
        _logger = logger;

        // Presigned URLs must use the scheme of a custom (local) endpoint.
        var presignEndpoint = string.IsNullOrWhiteSpace(_options.PresignServiceUrl) ? _options.ServiceUrl : _options.PresignServiceUrl;
        _protocol = presignEndpoint is { Length: > 0 } url && url.StartsWith("http://", StringComparison.OrdinalIgnoreCase)
            ? Protocol.HTTP
            : Protocol.HTTPS;
    }

    public UploadPolicyOptions GetPolicy(string purpose) =>
        !string.IsNullOrWhiteSpace(purpose) && _policies.TryGetValue(purpose, out var policy)
            ? policy
            : throw new FileValidationException($"Unknown upload purpose '{purpose}'.", FileValidationException.Codes.UnknownPurpose);

    public async Task<UploadTicket> CreateUploadAsync(
        string purpose,
        string fileName,
        string contentType,
        long sizeBytes,
        string ownerId,
        CancellationToken cancellationToken = default)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(ownerId);

        var policy = GetPolicy(purpose);
        EnsureTypeAllowed(policy, contentType);
        EnsureSize(policy, sizeBytes);

        var key = ObjectKey.Create(fileName, _options.TempPrefix, purpose, ownerId);
        var expires = _clock.UtcNow.AddMinutes(_options.UploadUrlExpiryMinutes);
        var originalName = Uri.EscapeDataString(ObjectKey.SafeFileName(fileName));

        var request = new GetPreSignedUrlRequest
        {
            BucketName = _options.BucketName,
            Key = key,
            Verb = HttpVerb.PUT,
            ContentType = contentType,
            Expires = expires.UtcDateTime,
            Protocol = _protocol,
        };
        request.Metadata.Add(OriginalNameMetadata, originalName);

        var url = await _presigner.GetPreSignedURLAsync(request).ConfigureAwait(false);

        // The client must send exactly these headers: they are part of the signature.
        var headers = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
        {
            ["Content-Type"] = contentType,
            ["x-amz-meta-" + OriginalNameMetadata] = originalName,
        };

        return new UploadTicket(key, new Uri(url), "PUT", headers, expires, policy.MaxBytes);
    }

    public async Task<StoredFile> CommitUploadAsync(
        string purpose,
        string uploadKey,
        string ownerId,
        CancellationToken cancellationToken = default)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(ownerId);

        var policy = GetPolicy(purpose);
        var tempKey = Normalize(uploadKey);

        // Only the uploader's own pending files for this purpose can be committed.
        var ownPrefix = ObjectKey.Prefix(_options.TempPrefix, purpose, ownerId);
        if (!tempKey.StartsWith(ownPrefix, StringComparison.Ordinal) || tempKey[ownPrefix.Length..].Contains('/', StringComparison.Ordinal))
        {
            throw new FileValidationException("This upload does not belong to you.", FileValidationException.Codes.NotOwner);
        }

        GetObjectMetadataResponse metadata;
        try
        {
            metadata = await _s3.GetObjectMetadataAsync(
                new GetObjectMetadataRequest { BucketName = _options.BucketName, Key = tempKey },
                cancellationToken).ConfigureAwait(false);
        }
        catch (AmazonS3Exception ex) when (ex.StatusCode == HttpStatusCode.NotFound)
        {
            throw new FileValidationException("The upload was not found or has expired. Upload the file again.", FileValidationException.Codes.NotFound);
        }

        var contentType = metadata.Headers.ContentType ?? string.Empty;
        var size = metadata.Headers.ContentLength;
        var fileName = OriginalName(metadata.Metadata[OriginalNameMetadata]);

        try
        {
            EnsureTypeAllowed(policy, contentType);
            EnsureSize(policy, size);
            await EnsureSignatureAsync(tempKey, contentType, cancellationToken).ConfigureAwait(false);
        }
        catch (FileValidationException)
        {
            // A rejected upload is never kept, so it can't be retried with another purpose.
            await DeleteAsync(tempKey, cancellationToken).ConfigureAwait(false);
            throw;
        }

        var finalKey = PermanentKey(policy, fileName);
        var copy = new CopyObjectRequest
        {
            SourceBucket = _options.BucketName,
            SourceKey = tempKey,
            DestinationBucket = _options.BucketName,
            DestinationKey = finalKey,
            ContentType = contentType,
            MetadataDirective = S3MetadataDirective.REPLACE,
            ServerSideEncryptionMethod = Encryption(policy.IsPublic),
        };
        copy.Metadata.Add(OriginalNameMetadata, Uri.EscapeDataString(fileName));
        if (UsesKms(policy.IsPublic))
        {
            copy.ServerSideEncryptionKeyManagementServiceKeyId = _options.KmsKeyId;
        }

        await _s3.CopyObjectAsync(copy, cancellationToken).ConfigureAwait(false);
        await DeleteAsync(tempKey, cancellationToken).ConfigureAwait(false);

        LogStored(_logger, finalKey, purpose, size);
        return new StoredFile(finalKey, purpose, contentType, size, fileName, policy.IsPublic);
    }

    public async Task<string> StageUploadAsync(
        string purpose,
        Stream content,
        string fileName,
        string contentType,
        string ownerId,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(content);
        ArgumentException.ThrowIfNullOrWhiteSpace(ownerId);

        var policy = GetPolicy(purpose);
        EnsureTypeAllowed(policy, contentType);

        var key = ObjectKey.Create(fileName, _options.TempPrefix, purpose, ownerId);
        var put = new PutObjectRequest
        {
            BucketName = _options.BucketName,
            Key = key,
            InputStream = content,
            AutoCloseStream = false,
            ContentType = contentType,
            ServerSideEncryptionMethod = Encryption(isPublic: false),
        };
        put.Metadata.Add(OriginalNameMetadata, Uri.EscapeDataString(ObjectKey.SafeFileName(fileName)));
        if (UsesKms(isPublic: false))
        {
            put.ServerSideEncryptionKeyManagementServiceKeyId = _options.KmsKeyId;
        }

        await _s3.PutObjectAsync(put, cancellationToken).ConfigureAwait(false);
        return key;
    }

    public async Task<StoredFile> UploadAsync(
        string purpose,
        Stream content,
        string fileName,
        string contentType,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(content);

        var policy = GetPolicy(purpose);
        EnsureTypeAllowed(policy, contentType);

        // Buffer non-seekable streams (bounded by the policy limit) so size and signature can be checked.
        var source = content;
        MemoryStream? buffer = null;
        if (!content.CanSeek)
        {
            buffer = new MemoryStream();
            await CopyBoundedAsync(content, buffer, policy.MaxBytes, cancellationToken).ConfigureAwait(false);
            buffer.Position = 0;
            source = buffer;
        }

        try
        {
            var start = source.Position;
            var size = source.Length - start;
            EnsureSize(policy, size);

            var header = new byte[FileSignatures.HeaderLength];
            var read = await source.ReadAtLeastAsync(header, header.Length, throwOnEndOfStream: false, cancellationToken)
                .ConfigureAwait(false);
            EnsureSignature(contentType, header.AsMemory(0, read));
            source.Position = start;

            var safeName = ObjectKey.SafeFileName(fileName);
            var key = PermanentKey(policy, safeName);
            var put = new PutObjectRequest
            {
                BucketName = _options.BucketName,
                Key = key,
                InputStream = source,
                AutoCloseStream = false,
                ContentType = contentType,
                ServerSideEncryptionMethod = Encryption(policy.IsPublic),
            };
            put.Metadata.Add(OriginalNameMetadata, Uri.EscapeDataString(safeName));
            if (UsesKms(policy.IsPublic))
            {
                put.ServerSideEncryptionKeyManagementServiceKeyId = _options.KmsKeyId;
            }

            await _s3.PutObjectAsync(put, cancellationToken).ConfigureAwait(false);

            LogStored(_logger, key, purpose, size);
            return new StoredFile(key, purpose, contentType, size, safeName, policy.IsPublic);
        }
        finally
        {
            if (buffer is not null)
            {
                await buffer.DisposeAsync().ConfigureAwait(false);
            }
        }
    }

    public async Task<Uri> GetDownloadUrlAsync(string key, string? downloadFileName = null)
    {
        var normalized = Normalize(key);
        var publicRoot = _options.PublicPrefix + "/";

        // Public files: the CDN serves the public prefix at its root.
        if (downloadFileName is null
            && normalized.StartsWith(publicRoot, StringComparison.Ordinal)
            && _options.PublicBaseUrl is { Length: > 0 } baseUrl)
        {
            return new Uri($"{baseUrl.TrimEnd('/')}/{normalized[publicRoot.Length..]}");
        }

        var request = new GetPreSignedUrlRequest
        {
            BucketName = _options.BucketName,
            Key = normalized,
            Verb = HttpVerb.GET,
            Expires = _clock.UtcNow.AddMinutes(_options.DownloadUrlExpiryMinutes).UtcDateTime,
            Protocol = _protocol,
        };

        if (downloadFileName is not null)
        {
            var safe = ObjectKey.SafeFileName(downloadFileName);
            request.ResponseHeaderOverrides = new ResponseHeaderOverrides
            {
                ContentDisposition = $"attachment; filename=\"{safe}\"; filename*=UTF-8''{Uri.EscapeDataString(safe)}",
            };
        }

        return new Uri(await _presigner.GetPreSignedURLAsync(request).ConfigureAwait(false));
    }

    public async Task<Stream> OpenReadAsync(string key, CancellationToken cancellationToken = default)
    {
        var response = await _s3.GetObjectAsync(
            new GetObjectRequest { BucketName = _options.BucketName, Key = Normalize(key) },
            cancellationToken).ConfigureAwait(false);
        return response.ResponseStream;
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
        catch (AmazonS3Exception ex) when (ex.StatusCode == HttpStatusCode.NotFound)
        {
            return false;
        }
    }

    public async Task DeleteAsync(string key, CancellationToken cancellationToken = default) =>
        await _s3.DeleteObjectAsync(
            new DeleteObjectRequest { BucketName = _options.BucketName, Key = Normalize(key) },
            cancellationToken).ConfigureAwait(false);

    public async IAsyncEnumerable<string> ListExpiredUploadsAsync(
        DateTimeOffset olderThanUtc,
        [System.Runtime.CompilerServices.EnumeratorCancellation] CancellationToken cancellationToken = default)
    {
        var request = new ListObjectsV2Request
        {
            BucketName = _options.BucketName,
            Prefix = _options.TempPrefix + "/",
        };

        ListObjectsV2Response response;
        do
        {
            response = await _s3.ListObjectsV2Async(request, cancellationToken).ConfigureAwait(false);
            foreach (var obj in response.S3Objects ?? [])
            {
                if (obj.LastModified is { } lastModified && lastModified.ToUniversalTime() < olderThanUtc.UtcDateTime)
                {
                    yield return obj.Key;
                }
            }

            request.ContinuationToken = response.NextContinuationToken;
        }
        while (response.IsTruncated == true);
    }

    private string PermanentKey(UploadPolicyOptions policy, string fileName)
    {
        var now = _clock.UtcNow;
        return ObjectKey.Create(
            fileName,
            policy.IsPublic ? _options.PublicPrefix : _options.PrivatePrefix,
            policy.Folder,
            now.ToString("yyyy", System.Globalization.CultureInfo.InvariantCulture),
            now.ToString("MM", System.Globalization.CultureInfo.InvariantCulture));
    }

    private async Task EnsureSignatureAsync(string key, string contentType, CancellationToken cancellationToken)
    {
        using var response = await _s3.GetObjectAsync(new GetObjectRequest
        {
            BucketName = _options.BucketName,
            Key = key,
            ByteRange = new ByteRange(0, FileSignatures.HeaderLength - 1),
        }, cancellationToken).ConfigureAwait(false);

        var header = new byte[FileSignatures.HeaderLength];
        var read = await response.ResponseStream
            .ReadAtLeastAsync(header, header.Length, throwOnEndOfStream: false, cancellationToken)
            .ConfigureAwait(false);
        EnsureSignature(contentType, header.AsMemory(0, read));
    }

    private static void EnsureSignature(string contentType, ReadOnlyMemory<byte> header)
    {
        if (!FileSignatures.Matches(contentType, header))
        {
            throw new FileValidationException(
                $"The file content is not a valid {contentType} file.", FileValidationException.Codes.SignatureMismatch);
        }
    }

    private static void EnsureTypeAllowed(UploadPolicyOptions policy, string? contentType)
    {
        if (string.IsNullOrWhiteSpace(contentType)
            || !policy.AllowedContentTypes.Contains(contentType, StringComparer.OrdinalIgnoreCase))
        {
            throw new FileValidationException(
                $"Files of type '{contentType}' are not allowed here. Allowed: {string.Join(", ", policy.AllowedContentTypes)}.",
                FileValidationException.Codes.TypeNotAllowed);
        }
    }

    private static void EnsureSize(UploadPolicyOptions policy, long sizeBytes)
    {
        if (sizeBytes <= 0)
        {
            throw new FileValidationException("The file is empty.", FileValidationException.Codes.Empty);
        }

        if (sizeBytes > policy.MaxBytes)
        {
            throw new FileValidationException(
                $"The file is larger than the {policy.MaxBytes / 1024.0 / 1024.0:0.#} MB limit.",
                FileValidationException.Codes.TooLarge);
        }
    }

    private static async Task CopyBoundedAsync(Stream source, Stream target, long maxBytes, CancellationToken cancellationToken)
    {
        var buffer = new byte[81920];
        long total = 0;
        int read;
        while ((read = await source.ReadAsync(buffer, cancellationToken).ConfigureAwait(false)) > 0)
        {
            total += read;
            if (total > maxBytes)
            {
                throw new FileValidationException(
                    $"The file is larger than the {maxBytes / 1024.0 / 1024.0:0.#} MB limit.", FileValidationException.Codes.TooLarge);
            }

            await target.WriteAsync(buffer.AsMemory(0, read), cancellationToken).ConfigureAwait(false);
        }
    }

    private ServerSideEncryptionMethod Encryption(bool isPublic) =>
        isPublic
            ? ServerSideEncryptionMethod.AES256 // the CDN (OAC) can read SSE-S3 objects without KMS grants
            : _options.ServerSideEncryption switch
            {
                "AES256" => ServerSideEncryptionMethod.AES256,
                "None" => ServerSideEncryptionMethod.None,
                _ => ServerSideEncryptionMethod.AWSKMS,
            };

    private bool UsesKms(bool isPublic) =>
        !isPublic && _options.ServerSideEncryption == "aws:kms" && !string.IsNullOrWhiteSpace(_options.KmsKeyId);

    private static string OriginalName(string? encoded) =>
        ObjectKey.SafeFileName(string.IsNullOrEmpty(encoded) ? null : Uri.UnescapeDataString(encoded));

    private static string Normalize(string key)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(key);
        return key.TrimStart('/');
    }

    [LoggerMessage(Level = LogLevel.Information, Message = "Stored file {Key} for {Purpose} ({SizeBytes} bytes).")]
    private static partial void LogStored(ILogger logger, string key, string purpose, long sizeBytes);
}
