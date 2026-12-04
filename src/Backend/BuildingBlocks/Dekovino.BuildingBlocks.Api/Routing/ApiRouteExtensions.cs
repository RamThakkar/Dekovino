using Dekovino.BuildingBlocks.Api.Paging;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;

namespace Dekovino.BuildingBlocks.Api.Routing;

/// <summary>
/// Single place that decides the public URL prefix of module endpoints. Every
/// module maps its routes through <see cref="MapApiGroup"/>, so introducing a
/// versioned prefix later (e.g. <c>/api/v1</c> once the mobile apps ship) is a
/// one-line change here plus the frontend api-client base path.
/// </summary>
public static class ApiRouteExtensions
{
    public const string Prefix = "/api";

    /// <summary>
    /// Maps <c>/api/{path}</c> as a route group tagged <paramref name="tag"/> in OpenAPI.
    /// </summary>
    /// <param name="app">The endpoint builder.</param>
    /// <param name="path">Resource path below the prefix, e.g. <c>serviceability/pincodes</c>.</param>
    /// <param name="tag">OpenAPI tag (shown as the Swagger UI section).</param>
    public static RouteGroupBuilder MapApiGroup(this IEndpointRouteBuilder app, string path, string tag)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(path);
        ArgumentException.ThrowIfNullOrWhiteSpace(tag);

        return app.MapGroup($"{Prefix}/{path.Trim('/')}").WithTags(tag).WithPageRequestValidation();
    }

    /// <summary>Builds an absolute API path (for Location headers), e.g. <c>/api/serviceability/pincodes/400001</c>.</summary>
    public static string ApiPath(string path) => $"{Prefix}/{(path ?? throw new ArgumentNullException(nameof(path))).TrimStart('/')}";
}
