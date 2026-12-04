namespace Dekovino.BuildingBlocks.Abstractions.Security;

public static class CurrentUserExtensions
{
    /// <summary>
    /// The caller's own tenant (client), for portal endpoints that act on "my company".
    /// The tenant always comes from the sign-in token, never from the request.
    /// Throws <see cref="UnauthorizedAccessException"/> (HTTP 403) for accounts without one.
    /// </summary>
    public static Guid RequireTenantId(this ICurrentUser user)
    {
        ArgumentNullException.ThrowIfNull(user);
        return user.TenantId ?? throw new UnauthorizedAccessException("This is only available to client accounts.");
    }
}
