using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Dekovino.BuildingBlocks.Identity.Entities;
using Dekovino.BuildingBlocks.Identity.Options;
using Dekovino.BuildingBlocks.Identity.Persistence;
using Dekovino.BuildingBlocks.Security.Authentication;
using Dekovino.BuildingBlocks.Security.Permissions;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;

namespace Dekovino.BuildingBlocks.Identity.Services;

/// <summary>
/// Issues HS256 JWTs whose claims EXACTLY match what the Security building block
/// validates: sub/NameIdentifier, name, email, role (per role), permission (per
/// effective permission), tenant_id. Refresh tokens are random, stored hashed,
/// and rotated on use.
/// </summary>
public sealed class TokenService : ITokenService
{
    private readonly PlatformIdentityDbContext _db;
    private readonly UserManager<ApplicationUser> _userManager;
    private readonly IPermissionResolver _permissions;
    private readonly JwtOptions _jwt;
    private readonly IdentityTokenOptions _opts;

    public TokenService(
        PlatformIdentityDbContext db,
        UserManager<ApplicationUser> userManager,
        IPermissionResolver permissions,
        IOptions<JwtOptions> jwt,
        IOptions<IdentityTokenOptions> opts)
    {
        _db = db;
        _userManager = userManager;
        _permissions = permissions;
        _jwt = jwt.Value;
        _opts = opts.Value;
    }

    public async Task<TokenPair> IssueAsync(ApplicationUser user, CancellationToken cancellationToken = default)
    {
        var now = DateTimeOffset.UtcNow;
        var accessExpires = now.AddMinutes(_opts.AccessTokenMinutes);

        var roles = await _userManager.GetRolesAsync(user).ConfigureAwait(false);
        var permissions = await _permissions.GetEffectivePermissionsAsync(user.Id, cancellationToken).ConfigureAwait(false);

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
        var (refreshRaw, refreshExpires) = await CreateRefreshTokenAsync(user.Id, now, cancellationToken).ConfigureAwait(false);

        return new TokenPair(accessToken, accessExpires, refreshRaw, refreshExpires);
    }

    public async Task<TokenPair> RefreshAsync(string refreshToken, CancellationToken cancellationToken = default)
    {
        var hash = Hash(refreshToken);
        var stored = await _db.RefreshTokens
            .Include(t => t.User)
            .SingleOrDefaultAsync(t => t.TokenHash == hash, cancellationToken)
            .ConfigureAwait(false)
            ?? throw new UnauthorizedAccessException("Invalid refresh token.");

        if (!stored.IsActive)
        {
            throw new UnauthorizedAccessException("Refresh token is expired or revoked.");
        }

        // Rotate: revoke the used token, issue a fresh pair.
        stored.RevokedAtUtc = DateTimeOffset.UtcNow;
        await _db.SaveChangesAsync(cancellationToken).ConfigureAwait(false);

        return await IssueAsync(stored.User, cancellationToken).ConfigureAwait(false);
    }

    public async Task RevokeAsync(string refreshToken, CancellationToken cancellationToken = default)
    {
        var hash = Hash(refreshToken);
        var stored = await _db.RefreshTokens
            .SingleOrDefaultAsync(t => t.TokenHash == hash, cancellationToken)
            .ConfigureAwait(false);
        if (stored is { RevokedAtUtc: null })
        {
            stored.RevokedAtUtc = DateTimeOffset.UtcNow;
            await _db.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        }
    }

    private async Task<(string Raw, DateTimeOffset Expires)> CreateRefreshTokenAsync(
        Guid userId, DateTimeOffset now, CancellationToken cancellationToken)
    {
        var raw = Convert.ToBase64String(RandomNumberGenerator.GetBytes(48));
        var expires = now.AddDays(_opts.RefreshTokenDays);
        _db.RefreshTokens.Add(new RefreshToken
        {
            UserId = userId,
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
