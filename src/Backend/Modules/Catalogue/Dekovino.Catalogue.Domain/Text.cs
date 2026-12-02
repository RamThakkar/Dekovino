using Dekovino.BuildingBlocks.Abstractions.Errors;

namespace Dekovino.Catalogue.Domain;

internal static class Text
{
    public static string? Optional(string? value, int maxLength, string field) =>
        string.IsNullOrWhiteSpace(value) ? null : Required(value, maxLength, field);

    public static string Required(string? value, int maxLength, string field)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            throw new DomainException($"{field} is required.", CatalogueErrors.Required);
        }

        var trimmed = value.Trim();
        return trimmed.Length <= maxLength
            ? trimmed
            : throw new DomainException($"{field} must be {maxLength} characters or fewer.", CatalogueErrors.TooLong);
    }
}
