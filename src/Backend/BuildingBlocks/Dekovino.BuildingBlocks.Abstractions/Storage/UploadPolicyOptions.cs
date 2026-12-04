namespace Dekovino.BuildingBlocks.Abstractions.Storage;

/// <summary>
/// What may be uploaded for one purpose (e.g. <c>product-image</c>,
/// <c>dealer-id-proof</c>). Policies are configuration
/// (<c>Storage:UploadPolicies:&lt;purpose&gt;</c>), so a new kind of upload, a new
/// size limit or a new file type needs no code change.
/// </summary>
public sealed class UploadPolicyOptions
{
    public const string SectionName = "Storage:UploadPolicies";

    /// <summary>Largest accepted file in bytes.</summary>
    public long MaxBytes { get; set; }

    /// <summary>Accepted MIME types. Each must have a file signature check (FileSignatures in BuildingBlocks.Storage).</summary>
    public string[] AllowedContentTypes { get; set; } = [];

    /// <summary>Folder under the public/private prefix, e.g. <c>products</c>.</summary>
    public string Folder { get; set; } = string.Empty;

    /// <summary>Public files are served by the CDN to anyone with the URL; private files only by presigned URL.</summary>
    public bool IsPublic { get; set; }

    /// <summary>The uploader must hold at least one of these permissions; empty means any signed-in user.</summary>
    public string[] RequiredPermissions { get; set; } = [];
}
