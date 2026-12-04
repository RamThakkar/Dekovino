using System.Net;
using System.Security.Claims;
using System.Text.Json.Serialization;
using System.Threading.RateLimiting;
using Dekovino.BuildingBlocks.Api.ClientLogging;
using Dekovino.BuildingBlocks.Api.ErrorHandling;
using Dekovino.BuildingBlocks.Api.Middleware;
using Dekovino.BuildingBlocks.Api.OpenApi;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Dekovino.BuildingBlocks.Api.DependencyInjection;

/// <summary>
/// Cross-cutting HTTP wiring shared by every API host. Hosts call
/// <see cref="AddPlatformApi"/> during service registration and
/// <see cref="UsePlatformApi"/> to build the middleware pipeline — guaranteeing
/// identical behaviour (incl. Swagger) across all APIs.
/// </summary>
public static class PlatformApiExtensions
{
    public const string DefaultCorsPolicy = "PlatformDefaultCors";

    public static IServiceCollection AddPlatformApi(
        this IServiceCollection services,
        IConfiguration configuration,
        string documentTitle)
    {
        ArgumentNullException.ThrowIfNull(configuration);

        // One RFC 9457 error shape for exceptions, validation and bare status codes.
        services.AddProblemDetails(options => options.CustomizeProblemDetails = ProblemDetailsDefaults.Customize);
        services.AddExceptionHandler<GlobalExceptionHandler>();

        // Wire format shared by every module: camelCase (framework default) and
        // enums as their names, so clients never depend on numeric enum values.
        services.ConfigureHttpJsonOptions(options =>
            options.SerializerOptions.Converters.Add(new JsonStringEnumConverter()));

        // OpenAPI document + (served later) Swagger UI.
        services.AddPlatformOpenApi(documentTitle);

        // Request-size limit (default 10 MB; overridable).
        var maxBytes = configuration.GetValue("Api:MaxRequestBodyBytes", 10L * 1024 * 1024);
        services.Configure<Microsoft.AspNetCore.Http.Features.FormOptions>(o =>
            o.MultipartBodyLengthLimit = maxBytes);

        AddForwardedHeaders(services, configuration);
        AddCors(services, configuration);
        AddRateLimiting(services, configuration);

        // Health checks (modules add their own DB/cache checks).
        services.AddHealthChecks();

        return services;
    }

    public static WebApplication UsePlatformApi(this WebApplication app)
    {
        ArgumentNullException.ThrowIfNull(app);

        // Order matters.
        // 1. Behind the ALB: restore the real client IP and scheme first, so rate
        //    limiting, HTTPS redirection and logs see the caller, not the load balancer.
        app.UseForwardedHeaders();

        // 2. Exception handling, so everything below is covered. Status-code pages
        //    give bodiless 401/403/404/429 responses the same ProblemDetails body.
        app.UseExceptionHandler();
        app.UseStatusCodePages();

        app.UseMiddleware<CorrelationIdMiddleware>();
        app.UseMiddleware<SecurityHeadersMiddleware>();

        app.UseHttpsRedirection();

        app.UseCors(DefaultCorsPolicy);

        // 3. Authenticate before rate limiting, so signed-in callers are limited
        //    per user and anonymous callers per IP.
        app.UseAuthentication();
        app.UseRateLimiter();
        app.UseAuthorization();

        // Swagger UI (gated by environment/config inside the extension).
        app.UsePlatformOpenApi();

        // Liveness/readiness.
        app.MapHealthChecks("/health/live");
        app.MapHealthChecks("/health/ready");

        // Client-side log ingest -> server logs -> CloudWatch (covered by the global limiter).
        app.MapClientLogIngest();

        return app;
    }

    /// <summary>
    /// Trusts X-Forwarded-For/-Proto only from the configured networks
    /// (<c>Api:ForwardedHeaders:KnownNetworks</c>, the VPC CIDR in AWS). With no
    /// configuration only loopback proxies are trusted, which is right for local runs.
    /// </summary>
    private static void AddForwardedHeaders(IServiceCollection services, IConfiguration configuration)
    {
        var knownNetworks = configuration.GetSection("Api:ForwardedHeaders:KnownNetworks").Get<string[]>() ?? [];

        services.Configure<ForwardedHeadersOptions>(options =>
        {
            options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;

            // The ALB appends exactly one hop; take that one, ignore anything the client sent.
            options.ForwardLimit = 1;

            foreach (var network in knownNetworks)
            {
                options.KnownIPNetworks.Add(System.Net.IPNetwork.Parse(network));
            }
        });
    }

    /// <summary>
    /// Explicit allowed origins from <c>Api:AllowedOrigins</c>. Fails at startup on
    /// wildcards or non-HTTPS origins (other than localhost). Tokens travel in the
    /// Authorization header, so credentials (cookies) are not allowed.
    /// </summary>
    private static void AddCors(IServiceCollection services, IConfiguration configuration)
    {
        var allowedOrigins = (configuration.GetSection("Api:AllowedOrigins").Get<string[]>() ?? [])
            .Select(NormalizeOrigin)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToArray();

        services.AddCors(options => options.AddPolicy(DefaultCorsPolicy, policy =>
        {
            if (allowedOrigins.Length > 0)
            {
                policy.WithOrigins(allowedOrigins)
                    .AllowAnyHeader()
                    .AllowAnyMethod()
                    .WithExposedHeaders(CorrelationIdMiddleware.HeaderName)
                    .SetPreflightMaxAge(TimeSpan.FromHours(1));
            }
        }));
    }

    private static string NormalizeOrigin(string origin)
    {
        var trimmed = origin.Trim().TrimEnd('/');
        if (!Uri.TryCreate(trimmed, UriKind.Absolute, out var uri)
            || uri.AbsolutePath != "/"
            || !string.IsNullOrEmpty(uri.Query))
        {
            throw new InvalidOperationException(
                $"Api:AllowedOrigins entry '{origin}' must be a bare origin such as https://admin.example.com.");
        }

        var isLocal = uri.IsLoopback;
        if (uri.Scheme != Uri.UriSchemeHttps && !(isLocal && uri.Scheme == Uri.UriSchemeHttp))
        {
            throw new InvalidOperationException(
                $"Api:AllowedOrigins entry '{origin}' must use https (http is allowed only for localhost).");
        }

        return trimmed;
    }

    /// <summary>
    /// A global fixed-window limit on every request (per user when signed in,
    /// otherwise per client IP), plus the stricter <see cref="RateLimitPolicies.Auth"/>
    /// policy for sign-in and token refresh. Limits are per API task.
    /// </summary>
    private static void AddRateLimiting(IServiceCollection services, IConfiguration configuration)
    {
        var permitPerMinute = configuration.GetValue("Api:RateLimit:PermitPerMinute", 300);
        var authPermitPerMinute = configuration.GetValue("Api:RateLimit:AuthPermitPerMinute", 10);

        services.AddRateLimiter(options =>
        {
            options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;

            options.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(httpContext =>
                RateLimitPartition.GetFixedWindowLimiter(
                    CallerKey(httpContext),
                    _ => FixedWindow(permitPerMinute)));

            // Sign-in and refresh: always per IP, so one source can't spray passwords
            // or burn through accounts (Identity lockout still protects each account).
            options.AddPolicy(RateLimitPolicies.Auth, httpContext =>
                RateLimitPartition.GetFixedWindowLimiter(
                    "ip:" + ClientIp(httpContext),
                    _ => FixedWindow(authPermitPerMinute)));
        });
    }

    private static FixedWindowRateLimiterOptions FixedWindow(int permitPerMinute) => new()
    {
        PermitLimit = permitPerMinute,
        Window = TimeSpan.FromMinutes(1),
        QueueProcessingOrder = QueueProcessingOrder.OldestFirst,
        QueueLimit = 0,
    };

    private static string CallerKey(HttpContext httpContext)
    {
        var userId = httpContext.User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? httpContext.User.FindFirstValue("sub");
        return userId is not null ? "user:" + userId : "ip:" + ClientIp(httpContext);
    }

    private static string ClientIp(HttpContext httpContext) =>
        httpContext.Connection.RemoteIpAddress?.ToString() ?? IPAddress.None.ToString();
}

/// <summary>Named rate-limit policies endpoints can opt into with RequireRateLimiting.</summary>
public static class RateLimitPolicies
{
    /// <summary>Strict per-IP limit for sign-in and token refresh.</summary>
    public const string Auth = "auth";
}
