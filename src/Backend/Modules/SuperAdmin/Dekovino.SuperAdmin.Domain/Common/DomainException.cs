namespace Dekovino.SuperAdmin.Domain.Common;

/// <summary>
/// Raised when a domain invariant is violated. Mapped to HTTP 409/422 at the API
/// boundary by the global exception handler. Never used for input validation —
/// that is FluentValidation's job in the Application layer.
/// </summary>
public class DomainException : Exception
{
    public DomainException(string message)
        : base(message)
    {
    }

    public DomainException(string message, Exception innerException)
        : base(message, innerException)
    {
    }
}
