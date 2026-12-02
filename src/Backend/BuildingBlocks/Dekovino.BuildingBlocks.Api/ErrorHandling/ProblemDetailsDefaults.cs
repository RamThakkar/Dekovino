using System.Diagnostics;
using Microsoft.AspNetCore.Http;

namespace Dekovino.BuildingBlocks.Api.ErrorHandling;

/// <summary>
/// The one error shape every API response uses (exceptions, validation results,
/// bare 401/403/404/429 status codes):
/// <code>
/// {
///   "type": "...", "title": "...", "status": 409, "detail": "...", "instance": "/api/...",
///   "errorCode": "pincode.already_registered",   // stable, machine-readable
///   "traceId": "4bf92f3577b34da6a3ce929d0e0e4736", // 32-hex W3C trace id (search logs/X-Ray by it)
///   "errors": { "code": ["..."] }                  // validation failures only
/// }
/// </code>
/// Mirrored by <c>ProblemDetails</c> in <c>packages/api-client/src/http.ts</c>.
/// </summary>
public static class ProblemDetailsDefaults
{
    public const string ErrorCodeKey = "errorCode";
    public const string TraceIdKey = "traceId";
    public const string ValidationFailed = "validation_failed";

    /// <summary>Applied to every ProblemDetails written through IProblemDetailsService.</summary>
    public static void Customize(ProblemDetailsContext context)
    {
        ArgumentNullException.ThrowIfNull(context);

        var problem = context.ProblemDetails;
        var httpContext = context.HttpContext;

        problem.Instance ??= httpContext.Request.Path.Value;

        // Replace the framework default (full traceparent) with the bare trace id,
        // which is what log queries and X-Ray search on.
        problem.Extensions[TraceIdKey] = Activity.Current?.TraceId.ToHexString() ?? httpContext.TraceIdentifier;

        problem.Extensions.TryAdd(ErrorCodeKey, ErrorCodeFor(problem.Status ?? httpContext.Response.StatusCode));
    }

    /// <summary>Default error code when the producer did not set a specific one.</summary>
    public static string ErrorCodeFor(int status) => status switch
    {
        StatusCodes.Status400BadRequest => ValidationFailed,
        StatusCodes.Status401Unauthorized => "unauthorized",
        StatusCodes.Status403Forbidden => "forbidden",
        StatusCodes.Status404NotFound => "not_found",
        StatusCodes.Status405MethodNotAllowed => "method_not_allowed",
        StatusCodes.Status409Conflict => "conflict",
        StatusCodes.Status413PayloadTooLarge => "payload_too_large",
        StatusCodes.Status415UnsupportedMediaType => "unsupported_media_type",
        StatusCodes.Status422UnprocessableEntity => "business_rule",
        StatusCodes.Status429TooManyRequests => "rate_limited",
        >= StatusCodes.Status500InternalServerError => "internal_error",
        _ => "error",
    };
}
