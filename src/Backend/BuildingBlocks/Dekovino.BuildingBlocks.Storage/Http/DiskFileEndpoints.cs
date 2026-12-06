using Dekovino.BuildingBlocks.Api.Routing;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.Routing;

namespace Dekovino.BuildingBlocks.Storage.Http;

/// <summary>
/// Stand-ins for S3 presigned URLs when <c>Storage:Provider</c> is <c>Disk</c>
/// (development and the LocalStaging server): <c>PUT</c> uploads a file and <c>GET</c> reads one. Like a
/// presigned URL, the token in the path is the only credential; it is
/// data-protected, names one key and verb, and expires. Hidden from Swagger.
/// </summary>
public static class DiskFileEndpoints
{
    /// <summary>Absolute path of the endpoints, e.g. <c>/api/files/local</c>.</summary>
    public static readonly string Route = ApiRouteExtensions.ApiPath("files/local");

    private const string CrossOriginResourcePolicy = "Cross-Origin-Resource-Policy";

    internal static void Map(IEndpointRouteBuilder app)
    {
        // File transfers can take longer than Api:RequestTimeoutSeconds on a slow connection;
        // Kestrel's minimum data rate still drops clients that stall.
        var group = app.MapGroup(Route).AllowAnonymous().ExcludeFromDescription();
        group.DisableRequestTimeout();
        group.MapPut("/{token}", UploadAsync);
        group.MapGet("/{token}", DownloadAsync);
    }

    private static async Task<IResult> UploadAsync(string token, HttpContext context, DiskFileStorageService storage)
    {
        var ticket = storage.ReadTicket(token, HttpMethods.Put);
        if (ticket is null)
        {
            return Results.StatusCode(StatusCodes.Status403Forbidden);
        }

        // Allow bodies up to the policy limit (Kestrel's default cap is lower for large PDFs).
        if (context.Features.Get<IHttpMaxRequestBodySizeFeature>() is { IsReadOnly: false } limit)
        {
            limit.MaxRequestBodySize = ticket.MaxBytes;
        }

        await storage.ReceiveAsync(ticket, context.Request.Body, context.Request.ContentType, context.RequestAborted);
        return Results.Ok();
    }

    private static async Task<IResult> DownloadAsync(string token, HttpContext context, DiskFileStorageService storage, CancellationToken cancellationToken)
    {
        var ticket = storage.ReadTicket(token, HttpMethods.Get);
        if (ticket is null)
        {
            return Results.StatusCode(StatusCodes.Status403Forbidden);
        }

        // Like an S3 presigned URL, the file may be shown by the portals on another origin
        // (an <img> or a PDF link); the signed, expiring token is the only credential.
        // SecurityHeadersMiddleware keeps this instead of its same-origin default.
        context.Response.Headers[CrossOriginResourcePolicy] = "cross-origin";

        var file = await storage.FindAsync(ticket.Key, cancellationToken);
        return file is { } found
            ? Results.File(found.Path, found.ContentType, ticket.DownloadFileName)
            : Results.NotFound();
    }
}
