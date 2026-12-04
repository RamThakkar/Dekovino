using Dekovino.BuildingBlocks.Abstractions.Errors;

namespace Dekovino.BuildingBlocks.Abstractions.Storage;

/// <summary>
/// An upload breaks its policy (unknown purpose, type not allowed, too large,
/// content doesn't match its type, upload missing or expired). HTTP 400 with an
/// <c>upload.*</c> error code from <see cref="Codes"/>.
/// </summary>
public sealed class FileValidationException : BadRequestException
{
    public FileValidationException(string message, string errorCode = Codes.Invalid)
        : base(message, errorCode)
    {
    }

    public static class Codes
    {
        public const string Invalid = "upload.invalid";
        public const string UnknownPurpose = "upload.unknown_purpose";
        public const string TypeNotAllowed = "upload.type_not_allowed";
        public const string TooLarge = "upload.too_large";
        public const string Empty = "upload.empty";
        public const string SignatureMismatch = "upload.content_mismatch";
        public const string NotFound = "upload.not_found";
        public const string NotOwner = "upload.not_owner";
    }
}
