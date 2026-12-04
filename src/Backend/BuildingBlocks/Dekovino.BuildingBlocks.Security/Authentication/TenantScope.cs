using System.Security.Claims;
using Dekovino.BuildingBlocks.Abstractions.Security;
using Microsoft.AspNetCore.Http;

namespace Dekovino.BuildingBlocks.Security.Authentication;

/// <summary><see cref="ITenantScope"/> for the current request (scoped).</summary>
public sealed class TenantScope(IHttpContextAccessor accessor) : ITenantScope
{
    public Guid? TenantId { get; private set; }

    public IDisposable Enter(Guid tenantId)
    {
        if (tenantId == Guid.Empty)
        {
            throw new ArgumentException("A tenant is required.", nameof(tenantId));
        }

        if (TenantId is not null || accessor.HttpContext?.User.FindFirstValue(HttpContextCurrentUser.TenantClaimType) is not null)
        {
            throw new UnauthorizedAccessException("Only a caller without a tenant can act within a client's data.");
        }

        TenantId = tenantId;
        return new Exit(this);
    }

    private sealed class Exit(TenantScope scope) : IDisposable
    {
        public void Dispose() => scope.TenantId = null;
    }
}
