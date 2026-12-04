namespace Dekovino.BuildingBlocks.Abstractions.Errors;

/// <summary>
/// What went wrong, independent of transport. The API maps each kind to one HTTP
/// status in a single place (GlobalExceptionHandler), so modules never deal with
/// status codes and new exception types need no handler change.
/// </summary>
public enum ErrorKind
{
    /// <summary>The input is malformed or fails a rule the caller can fix (400).</summary>
    Validation,

    /// <summary>The requested resource does not exist or is not visible to the caller (404).</summary>
    NotFound,

    /// <summary>The request clashes with current state, e.g. a duplicate or a stale version (409).</summary>
    Conflict,

    /// <summary>A domain invariant or business rule rejects the operation (422).</summary>
    BusinessRule,
}

/// <summary>
/// Base for every expected application error. Carries an <see cref="ErrorKind"/>
/// for the status mapping and a stable, machine-readable <see cref="ErrorCode"/>
/// that clients can switch on (the message is for humans and may change).
/// <para>
/// Error codes are lower snake case, optionally prefixed with the area:
/// <c>not_found</c>, <c>pincode.already_registered</c>.
/// </para>
/// </summary>
public abstract class AppException : Exception
{
    protected AppException(ErrorKind kind, string errorCode, string message, Exception? innerException = null)
        : base(message, innerException)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(errorCode);
        Kind = kind;
        ErrorCode = errorCode;
    }

    public ErrorKind Kind { get; }

    public string ErrorCode { get; }
}

/// <summary>The requested resource does not exist (or the caller cannot see it).</summary>
public class NotFoundException : AppException
{
    public NotFoundException(string message, string errorCode = "not_found")
        : base(ErrorKind.NotFound, errorCode, message)
    {
    }
}

/// <summary>The request conflicts with current state, e.g. a duplicate key.</summary>
public class ConflictException : AppException
{
    public ConflictException(string message, string errorCode = "conflict", Exception? innerException = null)
        : base(ErrorKind.Conflict, errorCode, message, innerException)
    {
    }
}

/// <summary>
/// Someone else changed the row since it was read (optimistic concurrency). The
/// client should reload and retry. Raised by the unit of work.
/// </summary>
public sealed class ConcurrencyException : ConflictException
{
    public ConcurrencyException(string message, Exception? innerException = null)
        : base(message, "concurrency_conflict", innerException)
    {
    }
}

/// <summary>
/// A domain invariant was violated. Raised by aggregates and value objects. Input
/// shape validation belongs in FluentValidation validators, not here.
/// </summary>
public class DomainException : AppException
{
    public DomainException(string message, string errorCode = "business_rule")
        : base(ErrorKind.BusinessRule, errorCode, message)
    {
    }
}

/// <summary>Input the caller can fix that is checked outside a validator (e.g. an uploaded file).</summary>
public class BadRequestException : AppException
{
    public BadRequestException(string message, string errorCode = "validation_failed")
        : base(ErrorKind.Validation, errorCode, message)
    {
    }
}
