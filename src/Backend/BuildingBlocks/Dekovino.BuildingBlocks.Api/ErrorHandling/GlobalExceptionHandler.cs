using System.Diagnostics;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Dekovino.BuildingBlocks.Api.ErrorHandling;

/// <summary>
/// Converts unhandled exceptions into RFC 7807 ProblemDetails responses. Known
/// application/domain exceptions are mapped by TYPE NAME to avoid a project
/// reference from this building block to every module. Internal error details are
/// never leaked to clients in non-development environments.
/// </summary>
public sealed class GlobalExceptionHandler : IExceptionHandler
{
    private readonly IHostEnvironment _environment;
    private readonly ILogger<GlobalExceptionHandler> _logger;

    public GlobalExceptionHandler(
        IHostEnvironment environment,
        ILogger<GlobalExceptionHandler> logger)
    {
        _environment = environment;
        _logger = logger;
    }

    public async ValueTask<bool> TryHandleAsync(
        HttpContext httpContext,
        Exception exception,
        CancellationToken cancellationToken)
    {
        var (status, title) = Map(exception);
        var traceId = Activity.Current?.Id ?? httpContext.TraceIdentifier;

        // Log full detail server-side (5xx as Error, 4xx as Warning).
        if (status >= StatusCodes.Status500InternalServerError)
        {
            _logger.LogError(exception, "Unhandled exception. TraceId={TraceId}", traceId);
        }
        else
        {
            _logger.LogWarning(exception, "Handled client error. TraceId={TraceId}", traceId);
        }

        var problem = new ProblemDetails
        {
            Status = status,
            Title = title,
            Type = $"https://httpstatuses.io/{status}",
            Instance = httpContext.Request.Path,
            // Only expose the message for 4xx or in Development; never leak 5xx internals in prod.
            Detail = status < StatusCodes.Status500InternalServerError || _environment.IsDevelopment()
                ? exception.Message
                : "An unexpected error occurred.",
        };
        problem.Extensions["traceId"] = traceId;

        httpContext.Response.StatusCode = status;
        await httpContext.Response
            .WriteAsJsonAsync(problem, cancellationToken)
            .ConfigureAwait(false);

        return true;
    }

    private static (int Status, string Title) Map(Exception exception) =>
        exception.GetType().Name switch
        {
            "ValidationException" => (StatusCodes.Status400BadRequest, "Validation failed."),
            "NotFoundException" => (StatusCodes.Status404NotFound, "Resource not found."),
            "ConflictException" => (StatusCodes.Status409Conflict, "Conflict."),
            "DomainException" => (StatusCodes.Status422UnprocessableEntity, "Business rule violated."),
            "UnauthorizedAccessException" => (StatusCodes.Status403Forbidden, "Forbidden."),
            _ => (StatusCodes.Status500InternalServerError, "An unexpected error occurred."),
        };
}
