using System.Globalization;
using Dekovino.BuildingBlocks.Abstractions.Storage;

namespace Dekovino.BuildingBlocks.Storage;

/// <summary>
/// Upload checks and key layout shared by every storage provider, so S3 and local
/// disk accept exactly the same files and lay them out the same way.
/// </summary>
internal static class UploadRules
{
    public static UploadPolicyOptions Policy(UploadPolicyDictionary policies, string purpose) =>
        !string.IsNullOrWhiteSpace(purpose) && policies.TryGetValue(purpose, out var policy)
            ? policy
            : throw new FileValidationException($"Unknown upload purpose '{purpose}'.", FileValidationException.Codes.UnknownPurpose);

    /// <summary>Only the uploader's own pending files for this purpose can be committed.</summary>
    public static void EnsureOwnPendingUpload(S3StorageOptions layout, string purpose, string ownerId, string tempKey)
    {
        var ownPrefix = ObjectKey.Prefix(layout.TempPrefix, purpose, ownerId);
        if (!tempKey.StartsWith(ownPrefix, StringComparison.Ordinal) || tempKey[ownPrefix.Length..].Contains('/', StringComparison.Ordinal))
        {
            throw new FileValidationException("This upload does not belong to you.", FileValidationException.Codes.NotOwner);
        }
    }

    public static string PermanentKey(S3StorageOptions layout, UploadPolicyOptions policy, string fileName, DateTimeOffset now) =>
        ObjectKey.Create(
            fileName,
            policy.IsPublic ? layout.PublicPrefix : layout.PrivatePrefix,
            policy.Folder,
            now.ToString("yyyy", CultureInfo.InvariantCulture),
            now.ToString("MM", CultureInfo.InvariantCulture));

    public static void EnsureTypeAllowed(UploadPolicyOptions policy, string? contentType)
    {
        if (string.IsNullOrWhiteSpace(contentType)
            || !policy.AllowedContentTypes.Contains(contentType, StringComparer.OrdinalIgnoreCase))
        {
            throw new FileValidationException(
                $"Files of type '{contentType}' are not allowed here. Allowed: {string.Join(", ", policy.AllowedContentTypes)}.",
                FileValidationException.Codes.TypeNotAllowed);
        }
    }

    public static void EnsureSize(UploadPolicyOptions policy, long sizeBytes)
    {
        if (sizeBytes <= 0)
        {
            throw new FileValidationException("The file is empty.", FileValidationException.Codes.Empty);
        }

        if (sizeBytes > policy.MaxBytes)
        {
            throw TooLarge(policy.MaxBytes);
        }
    }

    public static void EnsureSignature(string contentType, ReadOnlyMemory<byte> header)
    {
        if (!FileSignatures.Matches(contentType, header))
        {
            throw new FileValidationException(
                $"The file content is not a valid {contentType} file.", FileValidationException.Codes.SignatureMismatch);
        }
    }

    /// <summary>Reads the first bytes of <paramref name="stream"/> and checks them against <paramref name="contentType"/>.</summary>
    public static async Task EnsureSignatureAsync(Stream stream, string contentType, CancellationToken cancellationToken)
    {
        var header = new byte[FileSignatures.HeaderLength];
        var read = await stream.ReadAtLeastAsync(header, header.Length, throwOnEndOfStream: false, cancellationToken)
            .ConfigureAwait(false);
        EnsureSignature(contentType, header.AsMemory(0, read));
    }

    /// <summary>Copies <paramref name="source"/> to <paramref name="target"/>, failing once more than <paramref name="maxBytes"/> arrive.</summary>
    public static async Task CopyBoundedAsync(Stream source, Stream target, long maxBytes, CancellationToken cancellationToken)
    {
        var buffer = new byte[81920];
        long total = 0;
        int read;
        while ((read = await source.ReadAsync(buffer, cancellationToken).ConfigureAwait(false)) > 0)
        {
            total += read;
            if (total > maxBytes)
            {
                throw TooLarge(maxBytes);
            }

            await target.WriteAsync(buffer.AsMemory(0, read), cancellationToken).ConfigureAwait(false);
        }
    }

    public static string Normalize(string key)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(key);
        return key.TrimStart('/');
    }

    private static FileValidationException TooLarge(long maxBytes) =>
        new($"The file is larger than the {maxBytes / 1024.0 / 1024.0:0.#} MB limit.", FileValidationException.Codes.TooLarge);
}
