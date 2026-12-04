using Dekovino.BuildingBlocks.Abstractions.Storage;
using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Api.Routing;
using Dekovino.BuildingBlocks.Api.Validation;
using FluentValidation;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Routing;

namespace Dekovino.BuildingBlocks.Storage.Http;

/// <summary>Request for a presigned upload. <c>Purpose</c> names an upload policy (e.g. <c>product-image</c>).</summary>
public sealed record CreateUploadRequest(string Purpose, string FileName, string ContentType, long SizeBytes);

public sealed class CreateUploadRequestValidator : AbstractValidator<CreateUploadRequest>
{
    public CreateUploadRequestValidator()
    {
        RuleFor(x => x.Purpose).NotEmpty().MaximumLength(64);
        RuleFor(x => x.FileName).NotEmpty().MaximumLength(255);
        RuleFor(x => x.ContentType).NotEmpty().MaximumLength(100);
        RuleFor(x => x.SizeBytes).GreaterThan(0);
    }
}

/// <summary>
/// <c>POST /api/files/uploads</c>: step one of a browser upload. Checks the
/// declared file against the purpose's policy and the caller's permission, and
/// returns a presigned PUT. The client uploads straight to S3, then sends the
/// returned <c>uploadKey</c> with the form that uses the file; that module's
/// endpoint commits it (<see cref="IFileStorageService.CommitUploadAsync"/>).
/// </summary>
public static class FileUploadEndpoints
{
    public static IEndpointRouteBuilder MapFileUploadEndpoints(this IEndpointRouteBuilder app)
    {
        ArgumentNullException.ThrowIfNull(app);

        app.MapApiGroup("files", "Files")
            .RequireAuthorization()
            .MapPost("/uploads", CreateUploadAsync)
            .WithValidation<CreateUploadRequest>()
            .WithName("CreateUpload")
            .WithSummary("Get a presigned URL to upload one file for a purpose.");

        // Local-disk storage serves its own upload/download URLs.
        if (app.ServiceProvider.GetService(typeof(DiskFileStorageService)) is not null)
        {
            DiskFileEndpoints.Map(app);
        }

        return app;
    }

    private static async Task<Results<Ok<UploadTicket>, ForbidHttpResult>> CreateUploadAsync(
        CreateUploadRequest request,
        IFileStorageService storage,
        ICurrentUser currentUser,
        CancellationToken cancellationToken)
    {
        var policy = storage.GetPolicy(request.Purpose);
        if (policy.RequiredPermissions.Length > 0 && !policy.RequiredPermissions.Any(currentUser.HasPermission))
        {
            return TypedResults.Forbid();
        }

        var ticket = await storage.CreateUploadAsync(
            request.Purpose,
            request.FileName,
            request.ContentType,
            request.SizeBytes,
            currentUser.UserId ?? throw new InvalidOperationException("Authenticated caller has no user id."),
            cancellationToken);

        return TypedResults.Ok(ticket);
    }
}
