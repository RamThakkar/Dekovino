namespace Dekovino.BuildingBlocks.Storage;

/// <summary>
/// Thrown when an upload fails validation (disallowed content type, too large,
/// unsafe key). Mapped to HTTP 400/422 by the global exception handler.
/// </summary>
public sealed class FileValidationException : Exception
{
    public FileValidationException(string message)
        : base(message)
    {
    }
}
