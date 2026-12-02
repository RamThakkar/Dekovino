namespace Dekovino.BuildingBlocks.Contracts.Errors;

/// <summary>
/// A single field-level validation error (shared shape for the frontend's
/// ApiError.validationErrors). Backend validation + domain errors serialize to
/// RFC 7807 ProblemDetails; this type documents the common field-error contract
/// used in the ProblemDetails "errors" extension.
/// </summary>
public sealed record FieldError(string Field, IReadOnlyList<string> Messages);

/// <summary>
/// Common error envelope aligned with the RFC 7807 ProblemDetails the API emits.
/// Clients (and the frontend ApiError) can bind to this stable shape.
/// </summary>
public sealed record ApiErrorResponse
{
    public required int Status { get; init; }

    public required string Title { get; init; }

    public string? Detail { get; init; }

    public string? Type { get; init; }

    public string? Instance { get; init; }

    /// <summary>Correlation/trace id tying the client error to backend logs.</summary>
    public string? TraceId { get; init; }

    /// <summary>Field-level validation errors, when applicable.</summary>
    public IReadOnlyList<FieldError>? Errors { get; init; }
}
