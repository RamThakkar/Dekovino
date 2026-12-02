using System.Threading.RateLimiting;
using Dekovino.BuildingBlocks.Api.ClientLogging;
using Dekovino.BuildingBlocks.Api.ErrorHandling;
using Dekovino.BuildingBlocks.Api.Middleware;
using Dekovino.BuildingBlocks.Api.OpenApi;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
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
    public const string GlobalRateLimitPolicy = "global";

    public static IServiceCollection AddPlatformApi(
        this IServiceCollection services,
        IConfiguration configuration,
        string documentTitle)
    {
        ArgumentNullException.ThrowIfNull(configuration);

        // RFC 7807 problem details + global exception handler.
        services.AddProblemDetails();
        services.AddExceptionHandler<GlobalExceptionHandler>();

        // OpenAPI document + (served later) Swagger UI.
        services.AddPlatformOpenApi(documentTitle);

        // Request-size limit (default 10 MB; overridable).
        var maxBytes = configuration.GetValue("Api:MaxRequestBodyBytes", 10L * 1024 * 1024);
        services.Configure<Microsoft.AspNetCore.Http.Features.FormOptions>(o =>
            o.MultipartBodyLengthLimit = maxBytes);

        // CORS: explicit allowed origins from config (no wildcard with credentials).
        var allowedOrigins = configuration.GetSection("Api:AllowedOrigins").Get<string[]>()
            ?? [];
        services.AddCors(options => options.AddPolicy(DefaultCorsPolicy, policy =>
        {
            if (allowedOrigins.Length > 0)
            {
                policy.WithOrigins(allowedOrigins)
                    .AllowAnyHeader()
                    .AllowAnyMethod()
                    .AllowCredentials()
                    .WithExposedHeaders(CorrelationIdMiddleware.HeaderName);
            }
        }));

        // Rate limiting: fixed window per client (IP or authenticated subject).
        var permitPerMinute = configuration.GetValue("Api:RateLimit:PermitPerMinute", 300);
        services.AddRateLimiter(options =>
        {
            options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            options.AddPolicy(GlobalRateLimitPolicy, httpContext =>
            {
                var partitionKey = httpContext.User.Identity?.Name
                    ?? httpContext.Connection.RemoteIpAddress?.ToString()
                    ?? "anonymous";

                return RateLimitPartition.GetFixedWindowLimiter(partitionKey, _ =>
                    new FixedWindowRateLimiterOptions
                    {
                        PermitLimit = permitPerMinute,
                        Window = TimeSpan.FromMinutes(1),
                        QueueProcessingOrder = QueueProcessingOrder.OldestFirst,
                        QueueLimit = 0,
                    });
            });
        });

        // Health checks (modules add their own DB/cache checks).
        services.AddHealthChecks();

        return services;
    }

    public static WebApplication UsePlatformApi(this WebApplication app)
    {
        ArgumentNullException.ThrowIfNull(app);

        // Order matters. Exception handling first so everything below is covered.
        app.UseExceptionHandler();

        app.UseMiddleware<CorrelationIdMiddleware>();
        app.UseMiddleware<SecurityHeadersMiddleware>();

        app.UseHttpsRedirection();

        app.UseCors(DefaultCorsPolicy);

        app.UseRateLimiter();

        app.UseAuthentication();
        app.UseAuthorization();

        // Swagger UI (gated by environment/config inside the extension).
        app.UsePlatformOpenApi();

        // Liveness/readiness.
        app.MapHealthChecks("/health/live");
        app.MapHealthChecks("/health/ready");

        // Client-side log ingest -> server logs -> CloudWatch.
        app.MapClientLogIngest().RequireRateLimiting(GlobalRateLimitPolicy);

        return app;
    }
}
