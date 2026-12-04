using Microsoft.Extensions.Logging;

namespace Dekovino.BuildingBlocks.Identity.Services;

/// <summary>
/// Structured security events (sign-in, session and access changes). Each has a
/// fixed event id so CloudWatch metric filters and alarms can match it
/// (<c>{ $.EventId = 1004 }</c>; see <c>infra/modules/observability</c>).
/// Events carry user ids only: never emails, passwords or tokens.
/// </summary>
public static partial class SecurityEvents
{
    public const string Category = "Dekovino.Security";

    public static class Ids
    {
        public const int SignInSucceeded = 1001;
        public const int SignInFailed = 1002;
        public const int AccountLockedOut = 1003;
        public const int RefreshTokenReused = 1004;
        public const int SignedOut = 1005;
        public const int AccessChanged = 1006;
        public const int PasswordChanged = 1007;
    }

    [LoggerMessage(EventId = Ids.SignInSucceeded, Level = LogLevel.Information,
        Message = "Sign-in succeeded for user {UserId}.")]
    public static partial void SignInSucceeded(ILogger logger, Guid userId);

    /// <param name="logger">Logger.</param>
    /// <param name="reason">unknown_user, inactive, access_expired, locked_out or bad_password.</param>
    /// <param name="userId">The user when the account exists.</param>
    [LoggerMessage(EventId = Ids.SignInFailed, Level = LogLevel.Warning,
        Message = "Sign-in failed ({Reason}) for user {UserId}.")]
    public static partial void SignInFailed(ILogger logger, string reason, Guid? userId);

    [LoggerMessage(EventId = Ids.AccountLockedOut, Level = LogLevel.Warning,
        Message = "Account {UserId} is locked out after repeated failed sign-ins.")]
    public static partial void AccountLockedOut(ILogger logger, Guid userId);

    [LoggerMessage(EventId = Ids.RefreshTokenReused, Level = LogLevel.Warning,
        Message = "Refresh token reuse detected for user {UserId}; revoked {RevokedCount} token(s) in session {SessionId}.")]
    public static partial void RefreshTokenReused(ILogger logger, Guid userId, int revokedCount, Guid sessionId);

    [LoggerMessage(EventId = Ids.SignedOut, Level = LogLevel.Information,
        Message = "User {UserId} signed out of session {SessionId}.")]
    public static partial void SignedOut(ILogger logger, Guid userId, Guid sessionId);

    [LoggerMessage(EventId = Ids.AccessChanged, Level = LogLevel.Information,
        Message = "User {ActorId} changed access of user {TargetUserId}: {RoleCount} role(s), {OverrideCount} override(s); sessions revoked.")]
    public static partial void AccessChanged(ILogger logger, Guid? actorId, Guid targetUserId, int roleCount, int overrideCount);

    [LoggerMessage(EventId = Ids.PasswordChanged, Level = LogLevel.Information,
        Message = "User {UserId} changed their password (required change: {WasRequired}); other sessions revoked.")]
    public static partial void PasswordChanged(ILogger logger, Guid userId, bool wasRequired);

    /// <summary>Failure reasons for <see cref="SignInFailed"/>.</summary>
    public static class SignInFailure
    {
        public const string UnknownUser = "unknown_user";
        public const string Inactive = "inactive";
        public const string AccessExpired = "access_expired";
        public const string LockedOut = "locked_out";
        public const string BadPassword = "bad_password";
    }
}
