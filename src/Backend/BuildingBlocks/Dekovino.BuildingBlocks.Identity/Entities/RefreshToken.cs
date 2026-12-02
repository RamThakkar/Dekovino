namespace Dekovino.BuildingBlocks.Identity.Entities;

/// <summary>
/// A persisted, rotating refresh token. Stored hashed; one row per issued token.
/// <para>
/// Every sign-in starts a <see cref="FamilyId"/> (one session on one device).
/// Refreshing revokes the used token and issues the next one in the same family.
/// Presenting an already-revoked token means it was copied, so the whole family
/// is revoked and that session must sign in again.
/// </para>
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

    /// <summary>The sign-in session this token belongs to; shared by all its rotations.</summary>
    public Guid FamilyId { get; set; }

    /// <summary>Why the token was revoked (see <see cref="RefreshTokenRevocation"/>).</summary>
    public string? RevokedReason { get; set; }

    public bool IsActive => RevokedAtUtc is null && DateTimeOffset.UtcNow < ExpiresAtUtc;
}

/// <summary>Values for <see cref="RefreshToken.RevokedReason"/>.</summary>
public static class RefreshTokenRevocation
{
    public const string Rotated = "Rotated";
    public const string Reused = "ReuseDetected";
    public const string SignedOut = "SignedOut";
    public const string AccessChanged = "AccessChanged";
    public const string UserInactive = "UserInactive";
}
