using Microsoft.AspNetCore.Authorization;
using Microsoft.Extensions.Options;

namespace Dekovino.BuildingBlocks.Security.Authorization;

/// <summary>
/// Resolves an authorization policy on demand for any permission name used in
/// <c>RequireAuthorization("Module.Resource.Action")</c>. This avoids registering
/// a named policy per permission while keeping policy-based authorization.
/// Falls back to the default provider for non-permission policy names.
/// </summary>
public sealed class PermissionPolicyProvider : IAuthorizationPolicyProvider
{
    private readonly DefaultAuthorizationPolicyProvider _fallback;

    public PermissionPolicyProvider(IOptions<AuthorizationOptions> options)
    {
        _fallback = new DefaultAuthorizationPolicyProvider(options);
    }

    public Task<AuthorizationPolicy> GetDefaultPolicyAsync() =>
        _fallback.GetDefaultPolicyAsync();

    public Task<AuthorizationPolicy?> GetFallbackPolicyAsync() =>
        _fallback.GetFallbackPolicyAsync();

    public async Task<AuthorizationPolicy?> GetPolicyAsync(string policyName)
    {
        ArgumentNullException.ThrowIfNull(policyName);
        // A permission policy name contains dotted segments (e.g. SuperAdmin.Pincodes.Manage).
        if (policyName.Contains('.', StringComparison.Ordinal))
        {
            return new AuthorizationPolicyBuilder()
                .RequireAuthenticatedUser()
                .AddRequirements(new PermissionRequirement(policyName))
                .Build();
        }

        return await _fallback.GetPolicyAsync(policyName).ConfigureAwait(false);
    }
}
