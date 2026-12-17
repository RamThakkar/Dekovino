using System.Globalization;
using Dekovino.BuildingBlocks.Contracts.Paging;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;

namespace Dekovino.BuildingBlocks.Api.Paging;

/// <summary>
/// Refuses paging values outside the allowed range with a 400 ValidationProblem, so a caller
/// asking for 100000 rows learns the limit instead of silently getting 100. Only endpoints
/// with a <see cref="PageRequest"/> parameter get the filter. <see cref="PageRequest"/> still
/// clamps, as a safety net for internal callers. Every endpoint also refuses query values
/// longer than <see cref="MaxQueryValueLength"/> (search boxes, filters), so nobody can send
/// a huge search string to the database.
/// </summary>
public static class PageRequestValidation
{
    /// <summary>Longest accepted query-string value (search terms, filters, push tokens).</summary>
    public const int MaxQueryValueLength = 256;

    /// <summary>Longest accepted <c>relatedIds</c> value: a comma-separated list of up to one page (100) of ids.</summary>
    public const int MaxIdListLength = 4096;

    /// <summary>Adds the paging check (list endpoints) and the query-length check (all endpoints) below <paramref name="builder"/>.</summary>
    public static TBuilder WithPageRequestValidation<TBuilder>(this TBuilder builder)
        where TBuilder : IEndpointConventionBuilder
    {
        ArgumentNullException.ThrowIfNull(builder);

        return builder.AddEndpointFilterFactory((factoryContext, next) =>
        {
            var paged = factoryContext.MethodInfo.GetParameters().Any(p => p.ParameterType == typeof(PageRequest));

            return invocationContext =>
            {
                var query = invocationContext.HttpContext.Request.Query;
                var errors = paged ? Errors(query) : new Dictionary<string, string[]>(StringComparer.Ordinal);
                foreach (var (key, values) in query)
                {
                    var limit = string.Equals(key, "relatedIds", StringComparison.OrdinalIgnoreCase) ? MaxIdListLength : MaxQueryValueLength;
                    if (values.Any(v => v?.Length > limit))
                    {
                        errors[key] = [$"Use at most {limit} characters."];
                    }
                }

                return errors.Count > 0
                    ? ValueTask.FromResult<object?>(TypedResults.ValidationProblem(errors))
                    : next(invocationContext);
            };
        });
    }

    private static Dictionary<string, string[]> Errors(IQueryCollection query)
    {
        var errors = new Dictionary<string, string[]>(StringComparer.Ordinal);

        if (Value(query, nameof(PageRequest.PageNumber)) is < 1)
        {
            errors["pageNumber"] = ["Page number must be 1 or more."];
        }

        if (Value(query, nameof(PageRequest.PageSize)) is < 1 or > PageRequest.MaxPageSize)
        {
            errors["pageSize"] = [$"Page size must be between 1 and {PageRequest.MaxPageSize}."];
        }

        return errors;
    }

    // Non-numbers never get here: binding has already refused them with 400.
    private static int? Value(IQueryCollection query, string key) =>
        int.TryParse((string?)query[key], NumberStyles.Integer, CultureInfo.InvariantCulture, out var value) ? value : null;
}
