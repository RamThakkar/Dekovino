using System.Globalization;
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
using Microsoft.AspNetCore.Http.Timeouts;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.Server.Kestrel.Core;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Net.Http.Headers;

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

        // Request-size limit for every body (JSON and multipart), from Api:MaxRequestBodyBytes.
        var maxBytes = configuration.GetValue("Api:MaxRequestBodyBytes", 10L * 1024 * 1024);
        services.Configure<KestrelServerOptions>(o =>
        {
            // Connection and header limits against slow or flooding clients, from Kestrel:Limits
            // (MaxConcurrentConnections, RequestHeadersTimeout, KeepAliveTimeout, header counts).
            configuration.GetSection("Kestrel:Limits").Bind(o.Limits);
            o.Limits.MaxRequestBodySize = maxBytes;
        });

        // A request that runs longer than Api:RequestTimeoutSeconds is cancelled (504), so slow
        // calls can't pile up and exhaust the server. File transfers opt out (DisableRequestTimeout).
        var timeoutSeconds = configuration.GetValue("Api:RequestTimeoutSeconds", 30);
        services.AddRequestTimeouts(o => o.DefaultPolicy = new RequestTimeoutPolicy
        {
            Timeout = TimeSpan.FromSeconds(timeoutSeconds),
            TimeoutStatusCode = StatusCodes.Status504GatewayTimeout,
        });
        services.Configure<Microsoft.AspNetCore.Http.Features.FormOptions>(o =>
            o.MultipartBodyLengthLimit = maxBytes);

        // HSTS (applied outside Development): browsers keep to HTTPS for this long.
        services.AddHsts(o =>
        {
            o.MaxAge = TimeSpan.FromDays(configuration.GetValue("Api:Hsts:MaxAgeDays", 365));
            o.IncludeSubDomains = configuration.GetValue("Api:Hsts:IncludeSubDomains", true);
        });

        services.AddOptions<ClientLogOptions>()
            .Bind(configuration.GetSection(ClientLogOptions.SectionName))
            .ValidateDataAnnotations()
            .ValidateOnStart();

        AddForwardedHeaders(services, configuration);
        AddCors(services, configuration);
        AddRateLimiting(services, configuration);

        // Health checks: modules and building blocks add their own readiness checks;
        // the host maps the endpoints (MapPlatformHealthChecks).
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

        if (!app.Environment.IsDevelopment())
        {
            app.UseHsts();
        }

        app.UseHttpsRedirection();

        app.UseCors(DefaultCorsPolicy);

        // Swagger UI (gated by environment/config inside the extension). Before
        // authorization: the fallback policy (sign-in required) also covers requests
        // that match no endpoint, such as the Swagger UI page and its assets.
        app.UsePlatformOpenApi();

        // 3. Authenticate before rate limiting, so signed-in callers are limited
        //    per user and anonymous callers per IP.
        app.UseAuthentication();
        app.UseMiddleware<RequestContextLoggingMiddleware>();
        app.UseRateLimiter();
        app.UseAuthorization();
        app.UseRequestTimeouts();

        // Client-side log ingest -> server logs -> CloudWatch (own per-IP limit).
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
                    .WithExposedHeaders(CorrelationIdMiddleware.HeaderName, HeaderNames.RetryAfter)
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
    /// policy for sign-in and token refresh. Limits are per API task. Callers from
    /// <c>Api:RateLimit:ExemptNetworks</c> (CIDR, empty by default) are not limited: a load
    /// test run from the server itself measures capacity instead of the limiter.
    /// </summary>
    private static void AddRateLimiting(IServiceCollection services, IConfiguration configuration)
    {
        var exempt = (configuration.GetSection("Api:RateLimit:ExemptNetworks").Get<string[]>() ?? [])
            .Select(System.Net.IPNetwork.Parse)
            .ToArray();
        var permitPerMinute = configuration.GetValue("Api:RateLimit:PermitPerMinute", 300);
        var authPermitPerMinute = configuration.GetValue("Api:RateLimit:AuthPermitPerMinute", 10);
        var clientLogPermitPerMinute = configuration.GetValue(
            $"{ClientLogOptions.SectionName}:{nameof(ClientLogOptions.PermitPerMinute)}", new ClientLogOptions().PermitPerMinute);

        services.AddRateLimiter(options =>
        {
            options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;

            // Tell the caller when the window resets. Status-code pages still write the problem body.
            options.OnRejected = (context, _) =>
            {
                var wait = context.Lease.TryGetMetadata(MetadataName.RetryAfter, out var retryAfter)
                    ? retryAfter
                    : RateLimitWindow;
                context.HttpContext.Response.Headers.RetryAfter =
                    Math.Max(1, (int)Math.Ceiling(wait.TotalSeconds)).ToString(CultureInfo.InvariantCulture);
                return ValueTask.CompletedTask;
            };

            options.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(httpContext =>
                Partition(httpContext, exempt, CallerKey(httpContext), permitPerMinute));

            // Sign-in and refresh: always per IP, so one source can't spray passwords
            // or burn through accounts (Identity lockout still protects each account).
            options.AddPolicy(RateLimitPolicies.Auth, httpContext =>
                Partition(httpContext, exempt, "ip:" + ClientIp(httpContext), authPermitPerMinute));

            // Browser log relay: anonymous, so per IP and separate from the API budget.
            options.AddPolicy(ClientLogEndpoint.RateLimitPolicy, httpContext =>
                Partition(httpContext, exempt, "ip:" + ClientIp(httpContext), clientLogPermitPerMinute));
        });
    }

    private static RateLimitPartition<string> Partition(
        HttpContext httpContext, System.Net.IPNetwork[] exempt, string key, int permitPerMinute)
    {
        var ip = httpContext.Connection.RemoteIpAddress;
        if (ip is not null && exempt.Length > 0)
        {
            var address = ip.IsIPv4MappedToIPv6 ? ip.MapToIPv4() : ip;
            if (exempt.Any(network => network.Contains(address)))
            {
                return RateLimitPartition.GetNoLimiter("exempt");
            }
        }

        return RateLimitPartition.GetFixedWindowLimiter(key, _ => FixedWindow(permitPerMinute));
    }

    private static readonly TimeSpan RateLimitWindow = TimeSpan.FromMinutes(1);

    private static FixedWindowRateLimiterOptions FixedWindow(int permitPerMinute) => new()
    {
        PermitLimit = permitPerMinute,
        Window = RateLimitWindow,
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
