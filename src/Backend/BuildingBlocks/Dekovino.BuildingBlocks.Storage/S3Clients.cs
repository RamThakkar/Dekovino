using Amazon.S3;

namespace Dekovino.BuildingBlocks.Storage;

/// <summary>
/// The S3 client for storage calls and the one that signs URLs for browsers.
/// They are the same client except locally, where the browser reaches local storage at
/// <see cref="S3StorageOptions.PresignServiceUrl"/>.
/// </summary>
public sealed record S3Clients(IAmazonS3 Client, IAmazonS3 Presigner);
