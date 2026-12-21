using System.Security.Claims;
using Dekovino.Access.Api.Contracts;
using Dekovino.Access.Domain;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.BuildingBlocks.Abstractions.Values;
using Dekovino.BuildingBlocks.Api.DependencyInjection;
using Dekovino.BuildingBlocks.Api.Routing;
using Dekovino.BuildingBlocks.Api.Validation;
using Dekovino.BuildingBlocks.Identity.Entities;
using Dekovino.BuildingBlocks.Identity.Options;
using Dekovino.BuildingBlocks.Identity.Services;
using Dekovino.BuildingBlocks.Security.Permissions;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Dekovino.Access.Api.Endpoints;

/// <summary>
/// Authentication endpoints. Login/refresh are anonymous; me/logout require a
/// valid token. Login issues the JWT (with the user's effective permissions) that
/// every other API validates.
/// </summary>
public static class AuthEndpoints
{
    public static IEndpointRouteBuilder MapAuthEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapApiGroup("auth", "Auth");

        // Sign-in and refresh are anonymous, so they get the strict per-IP limit.
        group.MapPost("/login", LoginAsync).AllowAnonymous()
            .RequireRateLimiting(RateLimitPolicies.Auth)
            .WithValidation<LoginRequest>().ProducesProblem(StatusCodes.Status401Unauthorized).ProducesProblem(StatusCodes.Status423Locked).WithName("Login")
            .WithSummary("Sign in with email or mobile and password; returns an access token and a refresh token. 423 (auth.locked_out) once repeated wrong passwords have locked the account.");
        group.MapPost("/refresh", RefreshAsync).AllowAnonymous()
            .RequireRateLimiting(RateLimitPolicies.Auth)
            .WithValidation<RefreshRequest>().ProducesProblem(StatusCodes.Status401Unauthorized).WithName("Refresh")
            .WithSummary("Swap a refresh token for a new token pair; reusing an old refresh token ends the session.");
        group.MapPost("/logout", LogoutAsync).RequireAuthorization()
            .WithValidation<RefreshRequest>().WithName("Logout")
            .WithSummary("Sign out: revokes the refresh token.");
        group.MapGet("/me", MeAsync).RequireAuthorization().WithName("Me")
            .WithSummary("The signed-in user with roles and permissions.");
        group.MapPost("/change-password", ChangePasswordAsync).RequireAuthorization()
            .RequireRateLimiting(RateLimitPolicies.Auth)
            .WithValidation<ChangePasswordRequest>()
            .WithName("ChangePassword")
            .WithSummary("Replace your password (required on first sign-in when PasswordChangeRequired); returns new tokens.");

        return app;
    }

    private static async Task<Results<Ok<AuthResponse>, UnauthorizedHttpResult, ProblemHttpResult>> LoginAsync(
        LoginRequest request,
        UserManager<ApplicationUser> userManager,
        ITokenService tokenService,
        IBusinessCalendar calendar,
        IOptions<IdentityPolicyOptions> policy,
        ILoggerFactory loggerFactory,
        CancellationToken cancellationToken)
    {
        var logger = loggerFactory.CreateLogger(SecurityEvents.Category);

        // Every failure returns the same 401 so callers can't probe which accounts exist.
        // Dealers' user name is their normalised mobile number.
        var user = string.IsNullOrWhiteSpace(request.Mobile)
            ? await userManager.FindByEmailAsync(request.Email!)
            : await userManager.FindByNameAsync(PhoneNumber.Normalize(request.Mobile));
        if (user is null)
        {
            SecurityEvents.SignInFailed(logger, SecurityEvents.SignInFailure.UnknownUser, null);
            return TypedResults.Unauthorized();
        }

        if (!user.IsActive)
        {
            SecurityEvents.SignInFailed(logger, SecurityEvents.SignInFailure.Inactive, user.Id);
            return TypedResults.Unauthorized();
        }

        if (!user.CanSignIn(calendar.Today))
        {
            SecurityEvents.SignInFailed(logger, SecurityEvents.SignInFailure.AccessExpired, user.Id);
            return TypedResults.Unauthorized();
        }

        if (await userManager.IsLockedOutAsync(user))
        {
            SecurityEvents.SignInFailed(logger, SecurityEvents.SignInFailure.LockedOut, user.Id);
            return LockedOut(policy.Value.LockoutMinutes);
        }

        if (!await userManager.CheckPasswordAsync(user, request.Password))
        {
            await userManager.AccessFailedAsync(user);
            SecurityEvents.SignInFailed(logger, SecurityEvents.SignInFailure.BadPassword, user.Id);
            if (await userManager.IsLockedOutAsync(user))
            {
                SecurityEvents.AccountLockedOut(logger, user.Id);
                return LockedOut(policy.Value.LockoutMinutes);
            }

            return TypedResults.Unauthorized();
        }

        await userManager.ResetAccessFailedCountAsync(user);
        user.LastLoginAtUtc = DateTimeOffset.UtcNow;
        await userManager.UpdateAsync(user);

        var pair = await tokenService.IssueAsync(user, cancellationToken);
        SecurityEvents.SignInSucceeded(logger, user.Id);
        return TypedResults.Ok(ToResponse(pair));
    }

    /// <summary>
    /// Said only after the account has been locked by repeated wrong passwords (never for an unknown email),
    /// so a person is told to wait instead of retrying a password that would be refused anyway.
    /// </summary>
    private static ProblemHttpResult LockedOut(int minutes) => TypedResults.Problem(
        detail: $"Too many failed sign-in attempts. Try again in {minutes} minutes.",
        statusCode: StatusCodes.Status423Locked,
        extensions: new Dictionary<string, object?> { ["errorCode"] = AccessErrors.SignInLockedOut });

    private static async Task<Results<Ok<AuthResponse>, UnauthorizedHttpResult>> RefreshAsync(
        RefreshRequest request,
        ITokenService tokenService,
        CancellationToken cancellationToken)
    {
        try
        {
            var pair = await tokenService.RefreshAsync(request.RefreshToken, cancellationToken);
            return TypedResults.Ok(ToResponse(pair));
        }
        catch (UnauthorizedAccessException)
        {
            return TypedResults.Unauthorized();
        }
    }

    private static async Task<NoContent> LogoutAsync(
        RefreshRequest request,
        ClaimsPrincipal principal,
        ITokenService tokenService,
        CancellationToken cancellationToken)
    {
        // Only the caller's own session can be signed out with this endpoint.
        var userId = principal.FindFirstValue(ClaimTypes.NameIdentifier) ?? principal.FindFirstValue("sub");
        if (Guid.TryParse(userId, out var id))
        {
            await tokenService.RevokeAsync(request.RefreshToken, id, cancellationToken);
        }

        return TypedResults.NoContent();
    }

    private static async Task<Results<Ok<AuthResponse>, ValidationProblem, UnauthorizedHttpResult>> ChangePasswordAsync(
        ChangePasswordRequest request,
        ClaimsPrincipal principal,
        UserManager<ApplicationUser> userManager,
        ITokenService tokenService,
        ILoggerFactory loggerFactory,
        CancellationToken cancellationToken)
    {
        var id = principal.FindFirstValue(ClaimTypes.NameIdentifier) ?? principal.FindFirstValue("sub");
        var user = id is null ? null : await userManager.FindByIdAsync(id);
        if (user is null || !user.IsActive)
        {
            return TypedResults.Unauthorized();
        }

        // ChangePasswordAsync checks the current password and the password policy.
        var result = await userManager.ChangePasswordAsync(user, request.CurrentPassword, request.NewPassword);
        if (!result.Succeeded)
        {
            return TypedResults.ValidationProblem(new Dictionary<string, string[]>
            {
                [result.Errors.Any(e => e.Code == "PasswordMismatch") ? nameof(request.CurrentPassword) : nameof(request.NewPassword)] =
                    result.Errors.Select(e => e.Description).ToArray(),
            });
        }

        var wasRequired = user.MustChangePassword;
        user.MustChangePassword = false;
        await userManager.UpdateAsync(user);

        // Every other session ends; this caller continues with fresh tokens.
        await tokenService.RevokeAllAsync(user.Id, cancellationToken);
        var pair = await tokenService.IssueAsync(user, cancellationToken);
        SecurityEvents.PasswordChanged(loggerFactory.CreateLogger(SecurityEvents.Category), user.Id, wasRequired);
        return TypedResults.Ok(ToResponse(pair));
    }

    private static Ok<CurrentUserResponse> MeAsync(ClaimsPrincipal principal)
    {
        var id = principal.FindFirstValue(ClaimTypes.NameIdentifier) ?? principal.FindFirstValue("sub");
        // The JWT handler maps the "role" claim to ClaimTypes.Role on the way in; accept both.
        var roles = principal.Claims.Where(c => c.Type is "role" or ClaimTypes.Role).Select(c => c.Value).Distinct().ToList();
        var perms = principal.FindAll(Permissions.ClaimType).Select(c => c.Value).ToList();
        var tenant = principal.FindFirstValue("tenant_id");

        return TypedResults.Ok(new CurrentUserResponse(
            Id: Guid.TryParse(id, out var g) ? g : Guid.Empty,
            Email: principal.FindFirstValue(ClaimTypes.Email),
            FullName: principal.FindFirstValue("name"),
            TenantId: Guid.TryParse(tenant, out var t) ? t : null,
            Roles: roles,
            Permissions: perms,
            PasswordChangeRequired: principal.HasClaim(TokenService.PasswordChangeClaim, "true")));
    }

    private static AuthResponse ToResponse(TokenPair p) =>
        new(p.AccessToken, p.AccessTokenExpiresAtUtc, p.RefreshToken, p.RefreshTokenExpiresAtUtc, p.PasswordChangeRequired);
}
