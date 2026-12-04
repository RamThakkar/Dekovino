using System.Globalization;
using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.OpenApi;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Net.Http.Headers;
using Microsoft.OpenApi;

namespace Dekovino.BuildingBlocks.Api.OpenApi;

/// <summary>
/// Fills in what every operation shares, so endpoints only declare what is special to them:
/// <list type="bullet">
/// <item>a summary derived from the endpoint name when none is given;</item>
/// <item>the Bearer requirement, except on anonymous endpoints;</item>
/// <item>the ProblemDetails error responses the platform can return for this kind of operation.</item>
/// </list>
/// Responses an endpoint declares itself (ProducesProblem, WithValidation) are kept as they are.
/// </summary>
internal sealed class PlatformOperationTransformer : IOpenApiOperationTransformer
{
    public const string BearerScheme = "Bearer";
    private const string ProblemContentType = "application/problem+json";
    private const string ProblemSchema = nameof(ProblemDetails);

    public async Task TransformAsync(
        OpenApiOperation operation,
        OpenApiOperationTransformerContext context,
        CancellationToken cancellationToken)
    {
        var anonymous = context.Description.ActionDescriptor.EndpointMetadata.OfType<IAllowAnonymous>().Any();

        if (string.IsNullOrWhiteSpace(operation.Summary) && !string.IsNullOrWhiteSpace(operation.OperationId))
        {
            operation.Summary = Humanize(operation.OperationId);
        }

        if (!anonymous)
        {
            operation.Security ??= [];
            operation.Security.Add(new OpenApiSecurityRequirement
            {
                [new OpenApiSecuritySchemeReference(BearerScheme, context.Document)] = [],
            });
        }

        // One shared component, referenced from every error response (inline copies would add megabytes).
        var schema = await context.GetOrCreateSchemaAsync(typeof(ProblemDetails), null, cancellationToken)
            .ConfigureAwait(false);
        context.Document?.AddComponent(ProblemSchema, schema);
        var problem = new OpenApiSchemaReference(ProblemSchema, context.Document);
        operation.Responses ??= new OpenApiResponses();

        foreach (var status in ErrorStatuses(operation, context.Description.HttpMethod, anonymous))
        {
            var key = status.ToString(CultureInfo.InvariantCulture);
            if (operation.Responses.ContainsKey(key))
            {
                continue;
            }

            var response = new OpenApiResponse
            {
                Description = ReasonPhrases.GetReasonPhrase(status),
                Content = new Dictionary<string, OpenApiMediaType>
                {
                    [ProblemContentType] = new() { Schema = problem },
                },
            };

            if (status == StatusCodes.Status429TooManyRequests)
            {
                response.Headers = new Dictionary<string, IOpenApiHeader>
                {
                    [HeaderNames.RetryAfter] = new OpenApiHeader
                    {
                        Description = "Seconds to wait before trying again.",
                        Schema = new OpenApiSchema { Type = JsonSchemaType.Integer },
                    },
                };
            }

            operation.Responses[key] = response;
        }
    }

    /// <summary>
    /// The errors the shared pipeline can produce for an operation of this shape. Codes that only
    /// some endpoints return (for example 401 from an anonymous sign-in) are declared on the endpoint.
    /// </summary>
    private static IEnumerable<int> ErrorStatuses(OpenApiOperation operation, string? method, bool anonymous)
    {
        var hasBody = operation.RequestBody is not null;

        // Input that fails binding or validation.
        if (hasBody || operation.Parameters is { Count: > 0 })
        {
            yield return StatusCodes.Status400BadRequest;
        }

        if (!anonymous)
        {
            yield return StatusCodes.Status401Unauthorized;
            yield return StatusCodes.Status403Forbidden;
        }

        // An id in the path that doesn't exist or isn't visible to the caller.
        if (operation.Parameters?.Any(p => p.In == ParameterLocation.Path) == true)
        {
            yield return StatusCodes.Status404NotFound;
        }

        // A change that clashes with current state or breaks a business rule.
        if (!HttpMethods.IsGet(method ?? HttpMethods.Get))
        {
            yield return StatusCodes.Status409Conflict;
            yield return StatusCodes.Status422UnprocessableEntity;
        }

        // Body over Api:MaxRequestBodyBytes.
        if (hasBody)
        {
            yield return StatusCodes.Status413PayloadTooLarge;
        }

        // Every request counts against the global rate limit.
        yield return StatusCodes.Status429TooManyRequests;
    }

    /// <summary>"SearchClients" becomes "Search clients".</summary>
    internal static string Humanize(string name)
    {
        var text = new StringBuilder(name.Length + 8);
        for (var i = 0; i < name.Length; i++)
        {
            var c = name[i];
            var startsWord = i > 0 && char.IsUpper(c)
                && (char.IsLower(name[i - 1]) || (i + 1 < name.Length && char.IsLower(name[i + 1]) && char.IsUpper(name[i - 1])));
            if (startsWord)
            {
                text.Append(' ');
            }

            // Keep acronyms (two or more capitals in a row) as they are; "PDFFile" is "PDF file".
            var nextIsUpper = i + 1 < name.Length && char.IsUpper(name[i + 1]);
            var nextIsLower = i + 1 < name.Length && char.IsLower(name[i + 1]);
            var inAcronym = char.IsUpper(c) && (nextIsUpper || (i > 0 && char.IsUpper(name[i - 1]) && !nextIsLower));
            text.Append(i == 0 || inAcronym ? c : char.ToLowerInvariant(c));
        }

        return text.ToString();
    }
}
