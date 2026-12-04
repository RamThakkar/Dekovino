namespace Dekovino.BuildingBlocks.Abstractions.Storage;

/// <summary>
/// Everything a client needs to upload one file straight to storage: PUT the
/// bytes to <see cref="Url"/> with <see cref="Headers"/> before
/// <see cref="ExpiresAtUtc"/>, then send <see cref="UploadKey"/> with the form
/// that uses the file.
/// </summary>
public sealed record UploadTicket(
    string UploadKey,
    Uri Url,
    string Method,
    IReadOnlyDictionary<string, string> Headers,
    DateTimeOffset ExpiresAtUtc,
    long MaxBytes);

/// <summary>A verified file in its permanent location. Persist <see cref="Key"/> on the owning record.</summary>
public sealed record StoredFile(
    string Key,
    string Purpose,
    string ContentType,
    long SizeBytes,
    string FileName,
    bool IsPublic);

/// <summary>
/// File storage for every module. Application code depends on this, never on
/// the AWS SDK. The bucket is private: files are reached through CDN URLs (public
/// purposes) or short-lived presigned URLs (private purposes).
/// <para>
/// Browser uploads take two steps so abandoned uploads never become permanent:
/// <see cref="CreateUploadAsync"/> issues a presigned PUT to a temporary key;
/// when the business record is saved, the module calls
/// <see cref="CommitUploadAsync"/>, which verifies size, type and file signature
/// and moves the file to its permanent key. Uncommitted uploads expire.
/// </para>
/// </summary>
public interface IFileStorageService
{
    /// <summary>The configured upload policy for <paramref name="purpose"/>; throws if unknown.</summary>
    UploadPolicyOptions GetPolicy(string purpose);

    /// <summary>
    /// Validates the declared file against the purpose's policy and returns a
    /// presigned upload bound to <paramref name="ownerId"/>.
    /// </summary>
    Task<UploadTicket> CreateUploadAsync(
        string purpose,
        string fileName,
        string contentType,
        long sizeBytes,
        string ownerId,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Verifies an upload made with a ticket from <see cref="CreateUploadAsync"/>
    /// (same purpose and owner; size, type and signature) and moves it to its
    /// permanent key.
    /// </summary>
    Task<StoredFile> CommitUploadAsync(
        string purpose,
        string uploadKey,
        string ownerId,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Puts a server-made file where a browser upload for <paramref name="ownerId"/> would
    /// land and returns its upload key, to pass to the same use cases a browser upload
    /// feeds (imports, sample data). Validated on commit like any upload.
    /// </summary>
    Task<string> StageUploadAsync(
        string purpose,
        Stream content,
        string fileName,
        string contentType,
        string ownerId,
        CancellationToken cancellationToken = default);

    /// <summary>Server-side upload (files the backend creates, CSV exports, imports), validated like a browser upload.</summary>
    Task<StoredFile> UploadAsync(
        string purpose,
        Stream content,
        string fileName,
        string contentType,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// URL to read a stored file: the CDN URL for public files, otherwise a
    /// presigned URL. The CALLER must check the user may see the file first.
    /// With <paramref name="downloadFileName"/>, browsers save the file under that
    /// name instead of displaying it.
    /// </summary>
    Task<Uri> GetDownloadUrlAsync(string key, string? downloadFileName = null);

    Task<Stream> OpenReadAsync(string key, CancellationToken cancellationToken = default);

    Task<bool> ExistsAsync(string key, CancellationToken cancellationToken = default);

    Task DeleteAsync(string key, CancellationToken cancellationToken = default);

    /// <summary>Temporary (uncommitted) upload keys older than <paramref name="olderThanUtc"/>, for the cleanup job.</summary>
    IAsyncEnumerable<string> ListExpiredUploadsAsync(
        DateTimeOffset olderThanUtc,
        CancellationToken cancellationToken = default);
}
