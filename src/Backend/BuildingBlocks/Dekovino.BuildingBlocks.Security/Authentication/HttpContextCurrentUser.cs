using System.Security.Claims;
using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Security.Permissions;
using Microsoft.AspNetCore.Http;

namespace Dekovino.BuildingBlocks.Security.Authentication;

/// <summary>
/// <see cref="ICurrentUser"/> backed by the current request's authenticated
/// principal. Registered as scoped and consumed by auditing, tenant filtering
/// and authorization helpers.
/// </summary>
public sealed class HttpContextCurrentUser : ICurrentUser
{
    public const string TenantClaimType = "tenant_id";

    private readonly ClaimsPrincipal? _principal;
    private readonly ITenantScope? _scope;

    public HttpContextCurrentUser(IHttpContextAccessor accessor, ITenantScope? scope = null)
    {
        ArgumentNullException.ThrowIfNull(accessor);
        _principal = accessor.HttpContext?.User;
        _scope = scope;
    }

    public string? UserId =>
        _principal?.FindFirstValue(ClaimTypes.NameIdentifier)
        ?? _principal?.FindFirstValue("sub");

    public string? UserName =>
        _principal?.FindFirstValue(ClaimTypes.Name)
        ?? _principal?.FindFirstValue("name")
        ?? _principal?.FindFirstValue(ClaimTypes.Email);

    public bool IsAuthenticated => _principal?.Identity?.IsAuthenticated ?? false;

    /// <summary>The token's tenant, or the tenant entered through <see cref="ITenantScope"/> (callers without one).</summary>
    public Guid? TenantId
    {
        get
        {
            if (_scope?.TenantId is { } entered)
            {
                return entered;
            }

            var raw = _principal?.FindFirstValue(TenantClaimType);
            return Guid.TryParse(raw, out var id) ? id : null;
        }
    }

    public bool IsPlatformScope =>
        IsAuthenticated && HasPermission(Permissions.Permissions.SuperAdmin.TenantsAccessAll);

    public bool IsInRole(string role) => _principal?.IsInRole(role) ?? false;

    public bool HasPermission(string permission) =>
        _principal?.Claims.Any(c =>
            c.Type == Permissions.Permissions.ClaimType &&
            string.Equals(c.Value, permission, StringComparison.Ordinal)) ?? false;
}
