namespace Dekovino.SuperAdmin.Application.Common;

/// <summary>
/// Thrown when a request conflicts with current state (e.g. duplicate key).
/// Mapped to HTTP 409 by the global exception handler.
/// </summary>
public sealed class ConflictException : Exception
{
    public ConflictException(string message)
        : base(message)
    {
    }
}

/// <summary>
/// Thrown when a requested resource does not exist. Mapped to HTTP 404.
/// </summary>
public sealed class NotFoundException : Exception
{
    public NotFoundException(string message)
        : base(message)
    {
    }
}
