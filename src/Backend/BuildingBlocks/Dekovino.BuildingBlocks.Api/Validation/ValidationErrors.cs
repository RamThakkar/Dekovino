using System.Text.Json;
using FluentValidation.Results;

namespace Dekovino.BuildingBlocks.Api.Validation;

/// <summary>
/// Turns FluentValidation failures into the ProblemDetails <c>errors</c> map.
/// Keys are camelCased per path segment (<c>Lines[0].Quantity</c> becomes
/// <c>lines[0].quantity</c>) so they match the JSON field names the frontend sends.
/// </summary>
public static class ValidationErrors
{
    public static Dictionary<string, string[]> From(IEnumerable<ValidationFailure> failures)
    {
        ArgumentNullException.ThrowIfNull(failures);

        return failures
            .GroupBy(f => ToJsonPath(f.PropertyName), StringComparer.Ordinal)
            .ToDictionary(
                g => g.Key,
                g => g.Select(f => f.ErrorMessage).Distinct(StringComparer.Ordinal).ToArray(),
                StringComparer.Ordinal);
    }

    private static string ToJsonPath(string propertyName) =>
        string.IsNullOrEmpty(propertyName)
            ? string.Empty
            : string.Join('.', propertyName.Split('.').Select(JsonNamingPolicy.CamelCase.ConvertName));
}
