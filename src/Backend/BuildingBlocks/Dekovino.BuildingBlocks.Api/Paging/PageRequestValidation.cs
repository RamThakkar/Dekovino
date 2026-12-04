using System.Globalization;
using Dekovino.BuildingBlocks.Contracts.Paging;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;

namespace Dekovino.BuildingBlocks.Api.Paging;

/// <summary>
/// Refuses paging values outside the allowed range with a 400 ValidationProblem, so a caller
/// asking for 100000 rows learns the limit instead of silently getting 100. Only endpoints
/// with a <see cref="PageRequest"/> parameter get the filter. <see cref="PageRequest"/> still
/// clamps, as a safety net for internal callers.
/// </summary>
public static class PageRequestValidation
{
    /// <summary>Adds the paging check to every list endpoint below <paramref name="builder"/>.</summary>
    public static TBuilder WithPageRequestValidation<TBuilder>(this TBuilder builder)
        where TBuilder : IEndpointConventionBuilder
    {
        ArgumentNullException.ThrowIfNull(builder);

        return builder.AddEndpointFilterFactory((factoryContext, next) =>
        {
            if (!factoryContext.MethodInfo.GetParameters().Any(p => p.ParameterType == typeof(PageRequest)))
            {
                return next;
            }

            return invocationContext =>
            {
                var errors = Errors(invocationContext.HttpContext.Request.Query);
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
