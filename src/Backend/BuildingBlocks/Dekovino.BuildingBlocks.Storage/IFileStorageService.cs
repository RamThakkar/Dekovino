namespace Dekovino.BuildingBlocks.Storage;

/// <summary>Result of an upload: the object key the caller should persist.</summary>
public sealed record StoredObject(string Key, long SizeBytes, string ContentType);

/// <summary>A request to upload a file.</summary>
public sealed class FileUploadRequest
{
    public required Stream Content { get; init; }

    public required string FileName { get; init; }

    public required string ContentType { get; init; }

    /// <summary>Logical folder/prefix within the bucket (e.g. "designs/123").</summary>
    public string? KeyPrefix { get; init; }
}

/// <summary>
/// Provider-agnostic file storage. Application code depends on this, never on the
/// AWS SDK directly. Implementations keep buckets PRIVATE and issue time-limited
/// presigned URLs for client access.
/// </summary>
public interface IFileStorageService
{
    /// <summary>
    /// Validates (content-type + size) and uploads an object with server-side
    /// encryption. Returns the generated, collision-resistant object key.
    /// </summary>
    Task<StoredObject> UploadAsync(
        FileUploadRequest request,
        CancellationToken cancellationToken = default);

    /// <summary>Opens a read stream for an object.</summary>
    Task<Stream> DownloadAsync(string key, CancellationToken cancellationToken = default);

    Task DeleteAsync(string key, CancellationToken cancellationToken = default);

    Task<bool> ExistsAsync(string key, CancellationToken cancellationToken = default);

    /// <summary>
    /// Generates a time-limited presigned URL. The CALLER must authorize the
    /// request before invoking this — a presigned URL grants bearer access to a
    /// private object for its lifetime.
    /// </summary>
    Task<Uri> GetPresignedDownloadUrlAsync(
        string key,
        TimeSpan expiresIn,
        CancellationToken cancellationToken = default);

    /// <summary>Presigned URL that lets a client upload directly to a specific key.</summary>
    Task<Uri> GetPresignedUploadUrlAsync(
        string key,
        string contentType,
        TimeSpan expiresIn,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Lists keys under <paramref name="prefix"/> last modified before
    /// <paramref name="olderThanUtc"/>. Used by maintenance jobs (e.g. temp-file
    /// cleanup); not for request-path use.
    /// </summary>
    IAsyncEnumerable<string> ListExpiredKeysAsync(
        string prefix,
        DateTimeOffset olderThanUtc,
        CancellationToken cancellationToken = default);
}
