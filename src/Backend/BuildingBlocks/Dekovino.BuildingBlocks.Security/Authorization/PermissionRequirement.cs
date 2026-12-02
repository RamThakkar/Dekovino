using Microsoft.AspNetCore.Authorization;

namespace Dekovino.BuildingBlocks.Security.Authorization;

/// <summary>Authorization requirement satisfied when the caller holds a permission claim.</summary>
public sealed class PermissionRequirement : IAuthorizationRequirement
{
    public PermissionRequirement(string permission)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(permission);
        Permission = permission;
    }

    public string Permission { get; }
}
