using Dekovino.BuildingBlocks.Identity.Entities;

namespace Dekovino.BuildingBlocks.Identity.Services;

/// <summary>A token pair. <see cref="PasswordChangeRequired"/>: the access token has no permissions until the password is changed.</summary>
public sealed record TokenPair(
    string AccessToken,
    DateTimeOffset AccessTokenExpiresAtUtc,
    string RefreshToken,
    DateTimeOffset RefreshTokenExpiresAtUtc,
    bool PasswordChangeRequired = false);

/// <summary>
/// Mints JWT access tokens (stamped with the user's effective permissions, roles
/// and tenant) and manages rotating refresh tokens.
/// </summary>
public interface ITokenService
{
    /// <summary>Issues a token pair for a fresh sign-in (starts a new session family).</summary>
    Task<TokenPair> IssueAsync(ApplicationUser user, CancellationToken cancellationToken = default);

    /// <summary>
    /// Validates and rotates a refresh token, returning a new pair in the same session.
    /// Throws <see cref="UnauthorizedAccessException"/> if the token is unknown, expired
    /// or revoked, or the user is inactive or locked out. Reusing a revoked token
    /// revokes the whole session.
    /// </summary>
    Task<TokenPair> RefreshAsync(string refreshToken, CancellationToken cancellationToken = default);

    /// <summary>Signs out the session the token belongs to, if it belongs to <paramref name="userId"/>.</summary>
    Task RevokeAsync(string refreshToken, Guid userId, CancellationToken cancellationToken = default);

    /// <summary>Ends every session of the user (e.g. after a password change).</summary>
    Task RevokeAllAsync(Guid userId, CancellationToken cancellationToken = default);
}
