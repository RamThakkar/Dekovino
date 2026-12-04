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

    public HttpContextCurrentUser(IHttpContextAccessor accessor)
    {
        _principal = accessor.HttpContext?.User;
    }

    public string? UserId =>
        _principal?.FindFirstValue(ClaimTypes.NameIdentifier)
        ?? _principal?.FindFirstValue("sub");

    public string? UserName =>
        _principal?.FindFirstValue(ClaimTypes.Name)
        ?? _principal?.FindFirstValue("name")
        ?? _principal?.FindFirstValue(ClaimTypes.Email);

    public bool IsAuthenticated => _principal?.Identity?.IsAuthenticated ?? false;

    public Guid? TenantId
    {
        get
        {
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
