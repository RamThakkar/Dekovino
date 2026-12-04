using Dekovino.BuildingBlocks.Security.Permissions;
using Microsoft.AspNetCore.Authorization;

namespace Dekovino.BuildingBlocks.Security.Authorization;

/// <summary>
/// Grants access when the authenticated principal carries a matching
/// "permission" claim. Permissions are resolved from roles/claims at token
/// issuance; this handler is the backend enforcement point (frontend guards are
/// never a security boundary).
/// </summary>
public sealed class PermissionAuthorizationHandler
    : AuthorizationHandler<PermissionRequirement>
{
    protected override Task HandleRequirementAsync(
        AuthorizationHandlerContext context,
        PermissionRequirement requirement)
    {
        ArgumentNullException.ThrowIfNull(context);
        var hasPermission = context.User.Claims.Any(c =>
            c.Type == Permissions.Permissions.ClaimType &&
            string.Equals(c.Value, requirement.Permission, StringComparison.Ordinal));

        if (hasPermission)
        {
            context.Succeed(requirement);
        }

        return Task.CompletedTask;
    }
}
