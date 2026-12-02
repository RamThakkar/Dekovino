using Dekovino.BuildingBlocks.Abstractions.Errors;
using Dekovino.BuildingBlocks.Api.Validation;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Dekovino.BuildingBlocks.Api.ErrorHandling;

/// <summary>
/// Converts exceptions into RFC 9457 ProblemDetails responses. Expected errors
/// derive from <see cref="AppException"/> and map by <see cref="ErrorKind"/>, so a
/// new exception type never needs a change here. Responses are written through
/// <see cref="IProblemDetailsService"/>, which adds <c>traceId</c> and
/// <c>errorCode</c> (see <see cref="ProblemDetailsDefaults"/>). Server error
/// details are only shown in Development.
/// </summary>
public sealed class GlobalExceptionHandler : IExceptionHandler
{
    /// <summary>Non-standard status (nginx convention) for requests the client abandoned.</summary>
    public const int ClientClosedRequest = 499;

    private readonly IProblemDetailsService _problemDetails;
    private readonly IHostEnvironment _environment;
    private readonly ILogger<GlobalExceptionHandler> _logger;

    public GlobalExceptionHandler(
        IProblemDetailsService problemDetails,
        IHostEnvironment environment,
        ILogger<GlobalExceptionHandler> logger)
    {
        _problemDetails = problemDetails;
        _environment = environment;
        _logger = logger;
    }

    public async ValueTask<bool> TryHandleAsync(
        HttpContext httpContext,
        Exception exception,
        CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(httpContext);
        ArgumentNullException.ThrowIfNull(exception);

        // The caller went away; nobody is listening, so log quietly and write nothing.
        if (exception is OperationCanceledException && httpContext.RequestAborted.IsCancellationRequested)
        {
            _logger.LogInformation("Request was cancelled by the client.");
            httpContext.Response.StatusCode = ClientClosedRequest;
            return true;
        }

        var problem = ToProblem(exception);

        if (problem.Status >= StatusCodes.Status500InternalServerError)
        {
            _logger.LogError(exception, "Unhandled exception.");
        }
        else
        {
            _logger.LogWarning(
                "Request failed with {StatusCode} {ErrorCode}: {Message}",
                problem.Status,
                problem.Extensions[ProblemDetailsDefaults.ErrorCodeKey],
                exception.Message);
        }

        httpContext.Response.StatusCode = problem.Status ?? StatusCodes.Status500InternalServerError;

        return await _problemDetails.TryWriteAsync(new ProblemDetailsContext
        {
            HttpContext = httpContext,
            ProblemDetails = problem,
            Exception = exception,
        }).ConfigureAwait(false);
    }

    private ProblemDetails ToProblem(Exception exception) => exception switch
    {
        FluentValidation.ValidationException validation => ValidationProblem(validation),

        AppException app => Problem(StatusFor(app.Kind), app.ErrorCode, app.Message),

        // Malformed JSON, missing required parameter, body too large (413), etc.
        BadHttpRequestException badRequest => Problem(
            badRequest.StatusCode,
            badRequest.StatusCode == StatusCodes.Status413PayloadTooLarge ? "payload_too_large" : "bad_request",
            badRequest.Message),

        // Raised by the tenant guard in AuditableDbContext on cross-tenant writes.
        UnauthorizedAccessException => Problem(
            StatusCodes.Status403Forbidden,
            "forbidden",
            "You do not have access to this resource."),

        _ => Problem(
            StatusCodes.Status500InternalServerError,
            "internal_error",
            _environment.IsDevelopment() ? exception.ToString() : "An unexpected error occurred."),
    };

    private static int StatusFor(ErrorKind kind) => kind switch
    {
        ErrorKind.Validation => StatusCodes.Status400BadRequest,
        ErrorKind.NotFound => StatusCodes.Status404NotFound,
        ErrorKind.Conflict => StatusCodes.Status409Conflict,
        ErrorKind.BusinessRule => StatusCodes.Status422UnprocessableEntity,
        _ => StatusCodes.Status500InternalServerError,
    };

    private static ProblemDetails Problem(int status, string errorCode, string detail)
    {
        var problem = new ProblemDetails { Status = status, Detail = detail };
        problem.Extensions[ProblemDetailsDefaults.ErrorCodeKey] = errorCode;
        return problem;
    }

    private static HttpValidationProblemDetails ValidationProblem(FluentValidation.ValidationException exception)
    {
        var problem = new HttpValidationProblemDetails(ValidationErrors.From(exception.Errors))
        {
            Status = StatusCodes.Status400BadRequest,
        };
        problem.Extensions[ProblemDetailsDefaults.ErrorCodeKey] = ProblemDetailsDefaults.ValidationFailed;
        return problem;
    }
}
