using Dekovino.BuildingBlocks.Abstractions.Errors;

namespace Dekovino.BuildingBlocks.Storage;

/// <summary>
/// Thrown when an upload fails validation (disallowed content type, too large,
/// unsafe key). Mapped to HTTP 400 with error code <c>invalid_file</c>.
/// </summary>
public sealed class FileValidationException : BadRequestException
{
    public FileValidationException(string message)
        : base(message, "invalid_file")
    {
    }
}
