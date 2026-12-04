using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.BuildingBlocks.Identity.Entities;
using Dekovino.BuildingBlocks.Identity.Options;
using Dekovino.BuildingBlocks.Identity.Persistence;
using Dekovino.BuildingBlocks.Security.Authentication;
using Dekovino.BuildingBlocks.Security.Permissions;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;

namespace Dekovino.BuildingBlocks.Identity.Services;

/// <summary>
/// Issues HS256 JWTs whose claims EXACTLY match what the Security building block
/// validates: sub/NameIdentifier, name, email, role (per role), permission (per
/// effective permission), tenant_id. Refresh tokens are random, stored hashed,
/// rotated on use, grouped per sign-in session, and revoked as a session when
/// reuse is detected.
/// </summary>
public sealed class TokenService : ITokenService
{
    /// <summary>Claim present while the account must change its password (see <see cref="ApplicationUser.MustChangePassword"/>).</summary>
    public const string PasswordChangeClaim = "pwd_change";

    private readonly PlatformIdentityDbContext _db;
    private readonly UserManager<ApplicationUser> _userManager;
    private readonly IPermissionResolver _permissions;
    private readonly JwtOptions _jwt;
    private readonly IdentityTokenOptions _opts;
    private readonly IBusinessCalendar _calendar;
    private readonly ILogger<TokenService> _logger;

    public TokenService(
        PlatformIdentityDbContext db,
        UserManager<ApplicationUser> userManager,
        IPermissionResolver permissions,
        IOptions<JwtOptions> jwt,
        IOptions<IdentityTokenOptions> opts,
        IBusinessCalendar calendar,
        ILogger<TokenService> logger)
    {
        ArgumentNullException.ThrowIfNull(jwt);
        ArgumentNullException.ThrowIfNull(opts);
        _db = db;
        _userManager = userManager;
        _permissions = permissions;
        _jwt = jwt.Value;
        _opts = opts.Value;
        _calendar = calendar;
        _logger = logger;
    }

    public Task<TokenPair> IssueAsync(ApplicationUser user, CancellationToken cancellationToken = default) =>
        IssueAsync(user ?? throw new ArgumentNullException(nameof(user)), familyId: Guid.CreateVersion7(), cancellationToken);

    private async Task<TokenPair> IssueAsync(ApplicationUser user, Guid familyId, CancellationToken cancellationToken)
    {
        var now = DateTimeOffset.UtcNow;
        var accessExpires = now.AddMinutes(_opts.AccessTokenMinutes);

        var roles = await _userManager.GetRolesAsync(user).ConfigureAwait(false);
        // Until a temporary password is replaced the token proves identity only: no permissions.
        IReadOnlyCollection<string> permissions = user.MustChangePassword
            ? []
            : await _permissions.GetEffectivePermissionsAsync(user.Id, cancellationToken).ConfigureAwait(false);

        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, user.Id.ToString()),
            new(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new("name", user.FullName ?? user.UserName ?? string.Empty),
            new(JwtRegisteredClaimNames.Jti, Guid.CreateVersion7().ToString()),
        };
        if (!string.IsNullOrEmpty(user.Email))
        {
            claims.Add(new Claim(ClaimTypes.Email, user.Email));
        }
        if (user.TenantId is { } tenantId)
        {
            claims.Add(new Claim(HttpContextCurrentUser.TenantClaimType, tenantId.ToString()));
        }
        if (user.MustChangePassword)
        {
            claims.Add(new Claim(PasswordChangeClaim, "true"));
        }

        claims.AddRange(roles.Select(r => new Claim("role", r)));
        claims.AddRange(permissions.Select(p => new Claim(Permissions.ClaimType, p)));

        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(_jwt.SigningKey));
        var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);
        var jwt = new JwtSecurityToken(
            issuer: _jwt.Issuer,
            audience: _jwt.Audience,
            claims: claims,
            notBefore: now.UtcDateTime,
            expires: accessExpires.UtcDateTime,
            signingCredentials: creds);

        var accessToken = new JwtSecurityTokenHandler().WriteToken(jwt);
        var (refreshRaw, refreshExpires) = await CreateRefreshTokenAsync(user.Id, familyId, now, cancellationToken).ConfigureAwait(false);

        return new TokenPair(accessToken, accessExpires, refreshRaw, refreshExpires, user.MustChangePassword);
    }

    public async Task<TokenPair> RefreshAsync(string refreshToken, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(refreshToken))
        {
            throw new UnauthorizedAccessException("Invalid refresh token.");
        }

        var hash = Hash(refreshToken);
        var stored = await _db.RefreshTokens
            .AsNoTracking()
            .Include(t => t.User)
            .SingleOrDefaultAsync(t => t.TokenHash == hash, cancellationToken)
            .ConfigureAwait(false)
            ?? throw new UnauthorizedAccessException("Invalid refresh token.");

        if (stored.RevokedAtUtc is not null)
        {
            // A revoked token came back: someone holds a copy. End the whole session.
            var revoked = await RevokeFamilyAsync(stored.FamilyId, RefreshTokenRevocation.Reused, cancellationToken)
                .ConfigureAwait(false);
            SecurityEvents.RefreshTokenReused(_logger, stored.UserId, revoked, stored.FamilyId);
            throw new UnauthorizedAccessException("Refresh token is revoked.");
        }

        if (stored.ExpiresAtUtc <= DateTimeOffset.UtcNow)
        {
            throw new UnauthorizedAccessException("Refresh token is expired.");
        }

        var user = stored.User;
        if (!user.CanSignIn(_calendar.Today) || await _userManager.IsLockedOutAsync(user).ConfigureAwait(false))
        {
            await RevokeFamilyAsync(stored.FamilyId, RefreshTokenRevocation.UserInactive, cancellationToken)
                .ConfigureAwait(false);
            throw new UnauthorizedAccessException("User is inactive, expired or locked out.");
        }

        // Rotate atomically: only one concurrent request can revoke this token.
        var now = DateTimeOffset.UtcNow;
        var rotated = await _db.RefreshTokens
            .Where(t => t.Id == stored.Id && t.RevokedAtUtc == null)
            .ExecuteUpdateAsync(
                s => s.SetProperty(t => t.RevokedAtUtc, now)
                      .SetProperty(t => t.RevokedReason, RefreshTokenRevocation.Rotated),
                cancellationToken)
            .ConfigureAwait(false);
        if (rotated == 0)
        {
            // Another request rotated it a moment ago (e.g. two tabs). Reject this one
            // without ending the session; a later replay of this token is caught above.
            throw new UnauthorizedAccessException("Refresh token was already used.");
        }

        return await IssueAsync(user, stored.FamilyId, cancellationToken).ConfigureAwait(false);
    }

    public async Task RevokeAsync(string refreshToken, Guid userId, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(refreshToken))
        {
            return;
        }

        var hash = Hash(refreshToken);
        var familyId = await _db.RefreshTokens
            .Where(t => t.TokenHash == hash && t.UserId == userId)
            .Select(t => (Guid?)t.FamilyId)
            .SingleOrDefaultAsync(cancellationToken)
            .ConfigureAwait(false);

        if (familyId is { } family)
        {
            await RevokeFamilyAsync(family, RefreshTokenRevocation.SignedOut, cancellationToken).ConfigureAwait(false);
            SecurityEvents.SignedOut(_logger, userId, family);
        }
    }

    public Task RevokeAllAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        var now = DateTimeOffset.UtcNow;
        return _db.RefreshTokens
            .Where(t => t.UserId == userId && t.RevokedAtUtc == null)
            .ExecuteUpdateAsync(
                s => s.SetProperty(t => t.RevokedAtUtc, now)
                      .SetProperty(t => t.RevokedReason, RefreshTokenRevocation.AccessChanged),
                cancellationToken);
    }

    private Task<int> RevokeFamilyAsync(Guid familyId, string reason, CancellationToken cancellationToken)
    {
        var now = DateTimeOffset.UtcNow;
        return _db.RefreshTokens
            .Where(t => t.FamilyId == familyId && t.RevokedAtUtc == null)
            .ExecuteUpdateAsync(
                s => s.SetProperty(t => t.RevokedAtUtc, now)
                      .SetProperty(t => t.RevokedReason, reason),
                cancellationToken);
    }

    private async Task<(string Raw, DateTimeOffset Expires)> CreateRefreshTokenAsync(
        Guid userId, Guid familyId, DateTimeOffset now, CancellationToken cancellationToken)
    {
        var raw = Convert.ToBase64String(RandomNumberGenerator.GetBytes(48));
        var expires = now.AddDays(_opts.RefreshTokenDays);
        _db.RefreshTokens.Add(new RefreshToken
        {
            UserId = userId,
            FamilyId = familyId,
            TokenHash = Hash(raw),
            CreatedAtUtc = now,
            ExpiresAtUtc = expires,
        });
        await _db.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        return (raw, expires);
    }

    private static string Hash(string value)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(value));
        return Convert.ToHexString(bytes);
    }
}
