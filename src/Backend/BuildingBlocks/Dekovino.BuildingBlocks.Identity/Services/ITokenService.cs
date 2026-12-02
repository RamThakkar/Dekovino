using Dekovino.BuildingBlocks.Identity.Entities;

namespace Dekovino.BuildingBlocks.Identity.Services;

/// <summary>Issued token pair returned to the client on login/refresh.</summary>
public sealed record TokenPair(
    string AccessToken,
    DateTimeOffset AccessTokenExpiresAtUtc,
    string RefreshToken,
    DateTimeOffset RefreshTokenExpiresAtUtc);

/// <summary>
/// Mints JWT access tokens (stamped with the user's effective permissions, roles
/// and tenant) and manages rotating refresh tokens.
/// </summary>
public interface ITokenService
{
    Task<TokenPair> IssueAsync(ApplicationUser user, CancellationToken cancellationToken = default);

    /// <summary>Validates + rotates a refresh token, returning a new pair. Throws if invalid/expired/revoked.</summary>
    Task<TokenPair> RefreshAsync(string refreshToken, CancellationToken cancellationToken = default);

    Task RevokeAsync(string refreshToken, CancellationToken cancellationToken = default);
}
