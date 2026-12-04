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

    /// <summary>The signed-in user's id, for "my ..." endpoints. Throws <see cref="UnauthorizedAccessException"/> (HTTP 403) without one.</summary>
    public static Guid RequireUserId(this ICurrentUser user)
    {
        ArgumentNullException.ThrowIfNull(user);
        return Guid.TryParse(user.UserId, out var id) ? id : throw new UnauthorizedAccessException("Sign in with a user account.");
    }
}
