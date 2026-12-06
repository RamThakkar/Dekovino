using Microsoft.AspNetCore.Http;

namespace Dekovino.BuildingBlocks.Api.Middleware;

/// <summary>
/// Adds conservative security response headers suitable for a JSON API. A strict
/// CSP is applied (APIs serve no HTML); Swagger UI relaxes CSP only on its own
/// paths via its middleware.
/// </summary>
public sealed class SecurityHeadersMiddleware
{
    private readonly RequestDelegate _next;

    public SecurityHeadersMiddleware(RequestDelegate next) => _next = next;

    public async Task InvokeAsync(HttpContext context)
    {
        ArgumentNullException.ThrowIfNull(context);
        var headers = context.Response.Headers;

        context.Response.OnStarting(() =>
        {
            headers["X-Content-Type-Options"] = "nosniff";
            headers["X-Frame-Options"] = "DENY";
            headers["Referrer-Policy"] = "no-referrer";
            // An endpoint may allow embedding elsewhere (signed file downloads); keep its choice.
            if (!headers.ContainsKey("Cross-Origin-Resource-Policy"))
            {
                headers["Cross-Origin-Resource-Policy"] = "same-origin";
            }

            headers["X-Permitted-Cross-Domain-Policies"] = "none";

            // Don't override Swagger UI's own needs on its path.
            if (!context.Request.Path.StartsWithSegments("/swagger", StringComparison.OrdinalIgnoreCase))
            {
                headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'";
            }

            return Task.CompletedTask;
        });

        await _next(context).ConfigureAwait(false);
    }
}
