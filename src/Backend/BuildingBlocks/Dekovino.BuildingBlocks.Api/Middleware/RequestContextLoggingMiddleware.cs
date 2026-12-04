using System.Diagnostics;
using Dekovino.BuildingBlocks.Abstractions.Security;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging;

namespace Dekovino.BuildingBlocks.Api.Middleware;

/// <summary>
/// Runs after authentication and adds the signed-in user and tenant to the
/// logging scope and the current trace, so every log line and span of the
/// request can be filtered by user or tenant. Only ids are recorded, never
/// names or emails.
/// </summary>
public sealed class RequestContextLoggingMiddleware
{
    private readonly RequestDelegate _next;
    private readonly ILogger<RequestContextLoggingMiddleware> _logger;

    public RequestContextLoggingMiddleware(RequestDelegate next, ILogger<RequestContextLoggingMiddleware> logger)
    {
        _next = next;
        _logger = logger;
    }

    public async Task InvokeAsync(HttpContext context, ICurrentUser currentUser)
    {
        ArgumentNullException.ThrowIfNull(context);
        ArgumentNullException.ThrowIfNull(currentUser);

        if (!currentUser.IsAuthenticated)
        {
            await _next(context).ConfigureAwait(false);
            return;
        }

        var tenantId = currentUser.TenantId?.ToString();
        Activity.Current?.SetTag("enduser.id", currentUser.UserId);
        Activity.Current?.SetTag("tenant.id", tenantId);

        using (_logger.BeginScope(new Dictionary<string, object?>
        {
            ["UserId"] = currentUser.UserId,
            ["TenantId"] = tenantId,
        }))
        {
            await _next(context).ConfigureAwait(false);
        }
    }
}
