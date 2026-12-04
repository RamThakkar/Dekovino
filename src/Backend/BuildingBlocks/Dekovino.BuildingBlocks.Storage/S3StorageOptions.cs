using Dekovino.BuildingBlocks.Abstractions.Storage;
using System.ComponentModel.DataAnnotations;

namespace Dekovino.BuildingBlocks.Storage;

/// <summary>
/// S3 connection and URL settings, bound from <c>Storage:S3</c>. What may be
/// uploaded is defined per purpose in <see cref="UploadPolicyOptions"/>.
/// </summary>
public sealed class S3StorageOptions
{
    public const string SectionName = "Storage:S3";

    /// <summary>The private assets bucket (Terraform output <c>assets_bucket_name</c>).</summary>
    [Required]
    public string BucketName { get; set; } = string.Empty;

    /// <summary>
    /// Custom S3 endpoint for S3-compatible local storage (RustFS in docker compose).
    /// Leave empty in AWS; the SDK then uses the regional endpoint and the task role.
    /// </summary>
    public string? ServiceUrl { get; set; }

    /// <summary>
    /// Endpoint written into presigned URLs when browsers reach the local storage
    /// at a different address than the API does (docker compose: the API uses
    /// <c>http://rustfs:9000</c>, the browser <c>http://localhost:9000</c>). Empty: same as <see cref="ServiceUrl"/>.
    /// </summary>
    public string? PresignServiceUrl { get; set; }

    /// <summary>Path-style addressing (required by most S3-compatible servers). Only used with <see cref="ServiceUrl"/>.</summary>
    public bool ForcePathStyle { get; set; }

    /// <summary>Region used to sign requests to the custom endpoint (S3-compatible servers usually expect us-east-1).</summary>
    public string SigningRegion { get; set; } = "us-east-1";

    /// <summary>Create <see cref="BucketName"/> at startup when it is missing. Custom (local) endpoints only.</summary>
    public bool CreateBucketIfMissing { get; set; }

    /// <summary>Static credentials for the local endpoint only. Never set in AWS (the task role is used).</summary>
    public string? AccessKey { get; set; }

    public string? SecretKey { get; set; }

    /// <summary>
    /// Encryption for private files: <c>aws:kms</c>, <c>AES256</c> or <c>None</c>
    /// (local storage only). Public files always use <c>AES256</c> so the CDN can read them.
    /// </summary>
    [RegularExpression("^(aws:kms|AES256|None)$")]
    public string ServerSideEncryption { get; set; } = "aws:kms";

    /// <summary>KMS key for <c>aws:kms</c>; empty uses the bucket's default key.</summary>
    public string? KmsKeyId { get; set; }

    /// <summary>
    /// Key prefix for uploads that are not committed yet. The bucket lifecycle rule
    /// and the worker's cleanup job delete objects here after a day.
    /// </summary>
    [Required]
    [RegularExpression("^[a-z0-9-]+$")]
    public string TempPrefix { get; set; } = "tmp";

    /// <summary>Key prefix for public files (served by the CDN). Everything else is private.</summary>
    [Required]
    [RegularExpression("^[a-z0-9-]+$")]
    public string PublicPrefix { get; set; } = "public";

    /// <summary>Private files live under this prefix.</summary>
    [Required]
    [RegularExpression("^[a-z0-9-]+$")]
    public string PrivatePrefix { get; set; } = "private";

    /// <summary>
    /// Base URL that serves <see cref="PublicPrefix"/> (the assets CloudFront
    /// distribution, whose origin path is that prefix). Empty: public files get
    /// presigned URLs like private ones.
    /// </summary>
    public string? PublicBaseUrl { get; set; }

    /// <summary>How long a presigned upload URL stays valid.</summary>
    [Range(1, 60)]
    public int UploadUrlExpiryMinutes { get; set; } = 15;

    /// <summary>How long a presigned download URL stays valid.</summary>
    [Range(1, 1440)]
    public int DownloadUrlExpiryMinutes { get; set; } = 15;

    /// <summary>Uncommitted uploads older than this are deleted by the cleanup job.</summary>
    [Range(1, 720)]
    public int TempMaxAgeHours { get; set; } = 24;
}
