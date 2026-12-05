using System.Security.Cryptography;
using System.Text.Json;
using Dekovino.BuildingBlocks.Abstractions.Storage;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.BuildingBlocks.Storage.Http;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Dekovino.BuildingBlocks.Storage;

/// <summary>What a disk "presigned" URL allows: one verb on one key until the token expires.</summary>
public sealed record DiskFileTicket(string Verb, string Key, string? ContentType, string? FileName, long MaxBytes, string? DownloadFileName);

/// <summary>
/// Development-only <see cref="IFileStorageService"/> that keeps files in a local
/// folder (<see cref="DiskStorageOptions.RootPath"/>), so the API runs without S3 or
/// RustFS. It follows the same two-step upload, policies and key layout as
/// <see cref="S3FileStorageService"/>. Instead of S3 presigned URLs it issues URLs
/// to <see cref="DiskFileEndpoints"/> carrying a time-limited, data-protected token.
/// Each file has a <c>.meta.json</c> sidecar with its content type and original name.
/// </summary>
public sealed partial class DiskFileStorageService : IFileStorageService
{
    private const string MetaSuffix = ".meta.json";
    private const string Purpose = "Dekovino.Storage.Disk.v1";

    private readonly string _root;
    private readonly string _baseUrl;
    private readonly IClock _clock;
    private readonly S3StorageOptions _layout;
    private readonly UploadPolicyDictionary _policies;
    private readonly ITimeLimitedDataProtector _protector;
    private readonly ILogger<DiskFileStorageService> _logger;

    public DiskFileStorageService(
        IClock clock,
        IOptions<S3StorageOptions> layout,
        IOptions<DiskStorageOptions> disk,
        IOptions<UploadPolicyDictionary> policies,
        IDataProtectionProvider dataProtection,
        IHostEnvironment environment,
        ILogger<DiskFileStorageService> logger)
    {
        ArgumentNullException.ThrowIfNull(layout);
        ArgumentNullException.ThrowIfNull(disk);
        ArgumentNullException.ThrowIfNull(policies);
        ArgumentNullException.ThrowIfNull(dataProtection);
        ArgumentNullException.ThrowIfNull(environment);

        // Local substitute for S3 (development, and the single-machine LocalStaging server).
        if (environment.IsProduction())
        {
            throw new InvalidOperationException($"{StorageProvider.ConfigurationKey}={StorageProvider.Disk} is not allowed in Production; use S3.");
        }

        _clock = clock;
        _layout = layout.Value;
        _policies = policies.Value;
        _logger = logger;
        _root = Path.TrimEndingDirectorySeparator(Path.GetFullPath(Path.Combine(environment.ContentRootPath, disk.Value.RootPath)));
        _baseUrl = disk.Value.BaseUrl.TrimEnd('/');
        _protector = dataProtection.CreateProtector(Purpose).ToTimeLimitedDataProtector();
        Directory.CreateDirectory(_root);
    }

    public UploadPolicyOptions GetPolicy(string purpose) => UploadRules.Policy(_policies, purpose);

    public Task<UploadTicket> CreateUploadAsync(
        string purpose,
        string fileName,
        string contentType,
        long sizeBytes,
        string ownerId,
        CancellationToken cancellationToken = default)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(ownerId);

        var policy = GetPolicy(purpose);
        UploadRules.EnsureTypeAllowed(policy, contentType);
        UploadRules.EnsureSize(policy, sizeBytes);

        var key = ObjectKey.Create(fileName, _layout.TempPrefix, purpose, ownerId);
        var expires = _clock.UtcNow.AddMinutes(_layout.UploadUrlExpiryMinutes);
        var url = TicketUrl(new DiskFileTicket(HttpMethods.Put, key, contentType, ObjectKey.SafeFileName(fileName), policy.MaxBytes, null), expires);
        var headers = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase) { ["Content-Type"] = contentType };

        return Task.FromResult(new UploadTicket(key, url, HttpMethods.Put, headers, expires, policy.MaxBytes));
    }

    public async Task<StoredFile> CommitUploadAsync(
        string purpose,
        string uploadKey,
        string ownerId,
        CancellationToken cancellationToken = default)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(ownerId);

        var policy = GetPolicy(purpose);
        var tempKey = UploadRules.Normalize(uploadKey);
        UploadRules.EnsureOwnPendingUpload(_layout, purpose, ownerId, tempKey);

        var path = PathOf(tempKey);
        var meta = await ReadMetaAsync(path, cancellationToken).ConfigureAwait(false);
        if (meta is null || !File.Exists(path))
        {
            throw new FileValidationException("The upload was not found or has expired. Upload the file again.", FileValidationException.Codes.NotFound);
        }

        var size = new FileInfo(path).Length;
        try
        {
            UploadRules.EnsureTypeAllowed(policy, meta.ContentType);
            UploadRules.EnsureSize(policy, size);
            var file = File.OpenRead(path);
            await using (file.ConfigureAwait(false))
            {
                await UploadRules.EnsureSignatureAsync(file, meta.ContentType, cancellationToken).ConfigureAwait(false);
            }
        }
        catch (FileValidationException)
        {
            // A rejected upload is never kept, so it can't be retried with another purpose.
            await DeleteAsync(tempKey, cancellationToken).ConfigureAwait(false);
            throw;
        }

        var finalKey = UploadRules.PermanentKey(_layout, policy, meta.FileName, _clock.UtcNow);
        var finalPath = PathOf(finalKey);
        Directory.CreateDirectory(Path.GetDirectoryName(finalPath)!);
        File.Move(path, finalPath);
        File.Move(path + MetaSuffix, finalPath + MetaSuffix);

        LogStored(_logger, finalKey, purpose, size);
        return new StoredFile(finalKey, purpose, meta.ContentType, size, meta.FileName, policy.IsPublic);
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
        UploadRules.EnsureTypeAllowed(policy, contentType);

        var key = ObjectKey.Create(fileName, _layout.TempPrefix, purpose, ownerId);
        await WriteAsync(key, content, contentType, ObjectKey.SafeFileName(fileName), policy.MaxBytes, cancellationToken).ConfigureAwait(false);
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
        UploadRules.EnsureTypeAllowed(policy, contentType);

        var safeName = ObjectKey.SafeFileName(fileName);
        var key = UploadRules.PermanentKey(_layout, policy, safeName, _clock.UtcNow);
        var size = await WriteAsync(key, content, contentType, safeName, policy.MaxBytes, cancellationToken).ConfigureAwait(false);
        try
        {
            UploadRules.EnsureSize(policy, size);
            var file = File.OpenRead(PathOf(key));
            await using (file.ConfigureAwait(false))
            {
                await UploadRules.EnsureSignatureAsync(file, contentType, cancellationToken).ConfigureAwait(false);
            }
        }
        catch (FileValidationException)
        {
            await DeleteAsync(key, cancellationToken).ConfigureAwait(false);
            throw;
        }

        LogStored(_logger, key, purpose, size);
        return new StoredFile(key, purpose, contentType, size, safeName, policy.IsPublic);
    }

    public Task<Uri> GetDownloadUrlAsync(string key, string? downloadFileName = null)
    {
        var expires = _clock.UtcNow.AddMinutes(_layout.DownloadUrlExpiryMinutes);
        var download = downloadFileName is null ? null : ObjectKey.SafeFileName(downloadFileName);
        return Task.FromResult(TicketUrl(new DiskFileTicket(HttpMethods.Get, UploadRules.Normalize(key), null, null, 0, download), expires));
    }

    public Task<Stream> OpenReadAsync(string key, CancellationToken cancellationToken = default) =>
        Task.FromResult<Stream>(new FileStream(PathOf(key), FileMode.Open, FileAccess.Read, FileShare.Read, 81920, useAsync: true));

    public Task<bool> ExistsAsync(string key, CancellationToken cancellationToken = default) =>
        Task.FromResult(File.Exists(PathOf(key)));

    public Task DeleteAsync(string key, CancellationToken cancellationToken = default)
    {
        var path = PathOf(key);
        File.Delete(path);
        File.Delete(path + MetaSuffix);
        return Task.CompletedTask;
    }

    public async IAsyncEnumerable<string> ListExpiredUploadsAsync(
        DateTimeOffset olderThanUtc,
        [System.Runtime.CompilerServices.EnumeratorCancellation] CancellationToken cancellationToken = default)
    {
        var tempRoot = Path.Combine(_root, _layout.TempPrefix);
        if (!Directory.Exists(tempRoot))
        {
            yield break;
        }

        foreach (var path in Directory.EnumerateFiles(tempRoot, "*", SearchOption.AllDirectories))
        {
            cancellationToken.ThrowIfCancellationRequested();
            if (!path.EndsWith(MetaSuffix, StringComparison.Ordinal) && File.GetLastWriteTimeUtc(path) < olderThanUtc.UtcDateTime)
            {
                yield return Path.GetRelativePath(_root, path).Replace(Path.DirectorySeparatorChar, '/');
            }
        }

        await Task.CompletedTask.ConfigureAwait(false);
    }

    /// <summary>The ticket in <paramref name="token"/> when it is valid, unexpired and for <paramref name="verb"/>; otherwise null.</summary>
    public DiskFileTicket? ReadTicket(string token, string verb)
    {
        try
        {
            var ticket = JsonSerializer.Deserialize<DiskFileTicket>(_protector.Unprotect(token));
            return ticket is not null && string.Equals(ticket.Verb, verb, StringComparison.OrdinalIgnoreCase) ? ticket : null;
        }
        catch (Exception ex) when (ex is CryptographicException or JsonException or FormatException)
        {
            return null;
        }
    }

    /// <summary>Saves the body of a browser upload made with a PUT ticket (the S3 PUT equivalent).</summary>
    public async Task ReceiveAsync(DiskFileTicket ticket, Stream body, string? contentType, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(ticket);
        if (!string.Equals(ticket.ContentType, contentType, StringComparison.OrdinalIgnoreCase))
        {
            // S3 rejects a presigned PUT whose Content-Type differs from the signed one; do the same.
            throw new FileValidationException(
                $"Send the file with Content-Type '{ticket.ContentType}'.", FileValidationException.Codes.TypeNotAllowed);
        }

        await WriteAsync(ticket.Key, body, ticket.ContentType!, ticket.FileName ?? "file", ticket.MaxBytes, cancellationToken).ConfigureAwait(false);
    }

    /// <summary>Path and content type of a stored file, or null when it doesn't exist.</summary>
    public async Task<(string Path, string ContentType)?> FindAsync(string key, CancellationToken cancellationToken)
    {
        var path = PathOf(key);
        var meta = await ReadMetaAsync(path, cancellationToken).ConfigureAwait(false);
        return meta is not null && File.Exists(path) ? (path, meta.ContentType) : null;
    }

    private Uri TicketUrl(DiskFileTicket ticket, DateTimeOffset expires) =>
        new($"{_baseUrl}{DiskFileEndpoints.Route}/{_protector.Protect(JsonSerializer.Serialize(ticket), expires)}");

    private async Task<long> WriteAsync(string key, Stream content, string contentType, string fileName, long maxBytes, CancellationToken cancellationToken)
    {
        var path = PathOf(key);
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        try
        {
            var file = new FileStream(path, FileMode.Create, FileAccess.Write, FileShare.None, 81920, useAsync: true);
            await using (file.ConfigureAwait(false))
            {
                await UploadRules.CopyBoundedAsync(content, file, maxBytes > 0 ? maxBytes : long.MaxValue, cancellationToken).ConfigureAwait(false);
            }
        }
        catch
        {
            File.Delete(path);
            throw;
        }

        await File.WriteAllTextAsync(path + MetaSuffix, JsonSerializer.Serialize(new Meta(contentType, fileName)), cancellationToken)
            .ConfigureAwait(false);
        return new FileInfo(path).Length;
    }

    private static async Task<Meta?> ReadMetaAsync(string path, CancellationToken cancellationToken)
    {
        var metaPath = path + MetaSuffix;
        return File.Exists(metaPath)
            ? JsonSerializer.Deserialize<Meta>(await File.ReadAllTextAsync(metaPath, cancellationToken).ConfigureAwait(false))
            : null;
    }

    /// <summary>Maps a key to a path under the root; a key that would escape the root is treated as missing.</summary>
    private string PathOf(string key)
    {
        var relative = UploadRules.Normalize(key).Replace('/', Path.DirectorySeparatorChar);
        var full = Path.GetFullPath(Path.Combine(_root, relative));
        return full.StartsWith(_root + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase)
            ? full
            : throw new FileValidationException("The file was not found.", FileValidationException.Codes.NotFound);
    }

    private sealed record Meta(string ContentType, string FileName);

    [LoggerMessage(Level = LogLevel.Information, Message = "Stored file {Key} for {Purpose} ({SizeBytes} bytes) on local disk.")]
    private static partial void LogStored(ILogger logger, string key, string purpose, long sizeBytes);
}
