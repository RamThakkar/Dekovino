namespace Dekovino.BuildingBlocks.Identity.Entities;

/// <summary>
/// A persisted, rotating refresh token. Stored hashed; one row per issued token.
/// Rotation: using a refresh token revokes it and issues a new one, so token
/// theft is detectable (a revoked token being reused is a signal).
/// </summary>
public sealed class RefreshToken
{
    public long Id { get; set; }

    public Guid UserId { get; set; }
    public ApplicationUser User { get; set; } = null!;

    /// <summary>SHA-256 hash of the token value (the raw value is never stored).</summary>
    public required string TokenHash { get; set; }

    public DateTimeOffset ExpiresAtUtc { get; set; }

    public DateTimeOffset CreatedAtUtc { get; set; }

    public DateTimeOffset? RevokedAtUtc { get; set; }

    public bool IsActive => RevokedAtUtc is null && DateTimeOffset.UtcNow < ExpiresAtUtc;
}
