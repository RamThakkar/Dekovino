using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Api.Paging;
using Dekovino.BuildingBlocks.Api.Routing;
using Dekovino.BuildingBlocks.Api.Validation;
using Dekovino.BuildingBlocks.Contracts.Paging;
using Dekovino.BuildingBlocks.Security.Permissions;
using Dekovino.Engagement.Application.Designs;
using Dekovino.Engagement.Domain.Designs;
using Dekovino.Notifications.Contracts;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Routing;

namespace Dekovino.Engagement.Api.Endpoints;

/// <summary>
/// Designer portal: "Request board". A designer sees and works only the requests assigned
/// to them (others are reported as not found): start, attach the final image ("Ready to
/// return"), return to the customer, nudge the customer.
/// </summary>
public static class DesignerPortalEndpoints
{
    public static IEndpointRouteBuilder MapDesignerPortalEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapApiGroup("designer/design-requests", "Designer portal").RequireAuthorization(Permissions.Designer.WorkspaceView);
        var edit = Permissions.Designer.DesignsEdit;

        group.MapGet("/", async Task<Ok<PagedResponse<DesignRequestDto>>> (
                DesignRequestService service, ICurrentUser user, [AsParameters] PageRequest page, DesignRequestStatus? status, bool? openOnly,
                bool? oldestFirst, string? search, CancellationToken cancellationToken) =>
                TypedResults.Ok((await service.SearchAsync(
                    new SearchDesignRequestsQuery(status, user.RequireUserId(), null, search, page.PageNumber, page.PageSize, openOnly, oldestFirst ?? false),
                    cancellationToken)).ToResponse()))
            .WithName("SearchMyDesignRequests").WithSummary("Requests assigned to me; newest raised first unless oldestFirst=true.");
        group.MapGet("/{id:guid}", async Task<Ok<DesignRequestDto>> (
                DesignRequestService service, ICurrentUser user, Guid id, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.GetForDesignerAsync(user.RequireUserId(), id, cancellationToken)))
            .WithName("GetMyDesignRequest");
        group.MapPost("/{id:guid}/start", async Task<Ok<DesignRequestDto>> (
                DesignRequestService service, ICurrentUser user, Guid id, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.StartAsync(user.RequireUserId(), id, cancellationToken)))
            .RequireAuthorization(edit).WithName("StartMyDesignRequest").WithSummary("Assigned → In progress.");
        group.MapPut("/{id:guid}/result", async Task<Ok<DesignRequestDto>> (
                DesignRequestService service, ICurrentUser user, Guid id, AttachDesignResultRequest request, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.AttachResultAsync(user.RequireUserId(), id, request, cancellationToken)))
            .WithValidation<AttachDesignResultRequest>().RequireAuthorization(edit).WithName("AttachMyDesignResult")
            .WithSummary("Attach or replace the final image (upload purpose design-result); the request becomes Ready to return.");
        group.MapPut("/{id:guid}/hotspots", async Task<Ok<DesignRequestDto>> (
                DesignRequestService service, ICurrentUser user, Guid id, SaveHotspotsRequest request, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.SetHotspotsAsync(user.RequireUserId(), id, request, cancellationToken)))
            .WithValidation<SaveHotspotsRequest>().RequireAuthorization(edit).WithName("SaveMyDesignHotspots")
            .WithSummary("Mark the changeable areas of the room photo, with suggested designs; the request becomes Ready to return.");
        group.MapPost("/{id:guid}/return", async Task<Ok<DesignRequestDto>> (
                DesignRequestService service, ICurrentUser user, Guid id, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.ReturnAsync(user.RequireUserId(), id, cancellationToken)))
            .RequireAuthorization(edit).WithName("ReturnMyDesign")
            .WithSummary("Return to customer: Delivered (needs hotspots or the final image); the customer is notified in the background.");
        group.MapPost("/{id:guid}/publish", async Task<Ok<DesignRequestDto>> (
                DesignRequestService service, ICurrentUser user, Guid id, SaveHotspotsRequest request, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.PublishAsync(user.RequireUserId(), id, request, cancellationToken)))
            .WithValidation<SaveHotspotsRequest>().RequireAuthorization(edit).WithName("PublishMyDesign")
            .WithSummary("Publish to customer: saves the hotspots and returns the room in one step; the customer gets WhatsApp and email.");
        group.MapPost("/{id:guid}/nudge", async Task<Ok<LoggedNotice>> (
                DesignRequestService service, ICurrentUser user, Guid id, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.NudgeCustomerAsync(user.RequireUserId(), id, cancellationToken)))
            .RequireAuthorization(edit).WithName("NudgeMyDesignCustomer").WithSummary("Nudge the end user about an open request.");
        return app;
    }
}
