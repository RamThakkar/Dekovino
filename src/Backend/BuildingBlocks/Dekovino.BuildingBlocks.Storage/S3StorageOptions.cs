using System.ComponentModel.DataAnnotations;

namespace Dekovino.BuildingBlocks.Storage;

/// <summary>Validated S3 configuration. Bound from "Storage:S3".</summary>
public sealed class S3StorageOptions
{
    public const string SectionName = "Storage:S3";

    /// <summary>Target bucket. MUST be a private bucket (no public ACLs).</summary>
    [Required]
    public string BucketName { get; set; } = string.Empty;

    /// <summary>Optional base key prefix for all objects (e.g. product/env scoping).</summary>
    public string BasePrefix { get; set; } = string.Empty;

    /// <summary>Max upload size in bytes (default 25 MB).</summary>
    [Range(1, 5_368_709_120)]
    public long MaxUploadBytes { get; set; } = 25L * 1024 * 1024;

    /// <summary>
    /// Allowed content types. Empty means "deny all" (fail closed) — configure
    /// explicitly per bucket/use-case.
    /// </summary>
    public string[] AllowedContentTypes { get; set; } =
    [
        "image/jpeg",
        "image/png",
        "image/webp",
        "application/pdf",
    ];

    /// <summary>Server-side encryption: "aws:kms" (default) or "AES256".</summary>
    public string ServerSideEncryption { get; set; } = "aws:kms";

    /// <summary>KMS key id/arn when using aws:kms. Null uses the bucket default key.</summary>
    public string? KmsKeyId { get; set; }

    /// <summary>Threshold above which multipart upload is used (default 100 MB).</summary>
    [Range(5_242_880, 5_368_709_120)]
    public long MultipartThresholdBytes { get; set; } = 100L * 1024 * 1024;
}
