using System.Buffers;
using System.Diagnostics;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging;

namespace Dekovino.BuildingBlocks.Api.Middleware;

/// <summary>
/// Gives every request a correlation id: the caller's <c>X-Correlation-Id</c> when
/// it is safe (1–64 characters from <c>[A-Za-z0-9._-]</c>), otherwise a new one.
/// The id is echoed on the response, stored for the audit trail
/// (<see cref="Get"/>), tagged on the trace and pushed into the logging scope.
/// Rejecting unsafe values stops log injection and oversized header values.
/// </summary>
public sealed class CorrelationIdMiddleware
{
    public const string HeaderName = "X-Correlation-Id";
    public const string LogProperty = "CorrelationId";
    public const string TraceTag = "correlation.id";
    public const int MaxLength = 64;

    private static readonly object ItemKey = new();
    private static readonly SearchValues<char> AllowedChars =
        SearchValues.Create("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789._-");

    private readonly RequestDelegate _next;
    private readonly ILogger<CorrelationIdMiddleware> _logger;

    public CorrelationIdMiddleware(RequestDelegate next, ILogger<CorrelationIdMiddleware> logger)
    {
        _next = next;
        _logger = logger;
    }

    /// <summary>The current request's correlation id, or null outside a request.</summary>
    public static string? Get(HttpContext? context) =>
        context?.Items.TryGetValue(ItemKey, out var value) == true ? value as string : null;

    public async Task InvokeAsync(HttpContext context)
    {
        ArgumentNullException.ThrowIfNull(context);

        var inbound = context.Request.Headers[HeaderName].ToString();
        var correlationId = IsSafe(inbound) ? inbound : Guid.CreateVersion7().ToString("N");

        context.Items[ItemKey] = correlationId;
        Activity.Current?.SetTag(TraceTag, correlationId);

        context.Response.OnStarting(() =>
        {
            context.Response.Headers[HeaderName] = correlationId;
            return Task.CompletedTask;
        });

        using (_logger.BeginScope(new Dictionary<string, object> { [LogProperty] = correlationId }))
        {
            await _next(context).ConfigureAwait(false);
        }
    }

    private static bool IsSafe(string value) =>
        value.Length is > 0 and <= MaxLength && !value.AsSpan().ContainsAnyExcept(AllowedChars);
}
