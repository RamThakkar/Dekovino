using System.ComponentModel.DataAnnotations;

namespace Dekovino.BuildingBlocks.Storage;

/// <summary>Which file storage the host uses, from <c>Storage:Provider</c>.</summary>
public static class StorageProvider
{
    public const string ConfigurationKey = "Storage:Provider";

    /// <summary>Amazon S3 (or an S3-compatible server such as RustFS). The default.</summary>
    public const string S3 = "S3";

    /// <summary>A folder on this machine (development and the LocalStaging server). Never in Production.</summary>
    public const string Disk = "Disk";
}

/// <summary>
/// Local-disk storage settings, bound from <c>Storage:Disk</c>. Used when
/// <c>Storage:Provider</c> is <c>Disk</c>, so the API runs without an S3 server.
/// Key layout, expiries and upload policies are the same as for S3
/// (<see cref="S3StorageOptions"/>, <c>Storage:UploadPolicies</c>).
/// </summary>
public sealed class DiskStorageOptions
{
    public const string SectionName = "Storage:Disk";

    /// <summary>Folder that holds the files; a relative path is resolved against the host's content root.</summary>
    [Required]
    public string RootPath { get; set; } = string.Empty;

    /// <summary>
    /// Base address of this API as the browser reaches it (e.g. <c>https://localhost:7443</c>).
    /// Upload and download URLs point here instead of to S3.
    /// </summary>
    [Required]
    [Url]
    public string BaseUrl { get; set; } = string.Empty;
}
