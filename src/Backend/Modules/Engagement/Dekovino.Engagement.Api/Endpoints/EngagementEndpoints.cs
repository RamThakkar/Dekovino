using Dekovino.BuildingBlocks.Api.Paging;
using Dekovino.BuildingBlocks.Api.Routing;
using Dekovino.BuildingBlocks.Api.Validation;
using Dekovino.BuildingBlocks.Contracts.Paging;
using Dekovino.BuildingBlocks.Security.Permissions;
using Dekovino.Engagement.Application.Designs;
using Dekovino.Engagement.Application.Enquiries;
using Dekovino.Engagement.Domain.Designs;
using Dekovino.Engagement.Domain.Enquiries;
using Dekovino.Notifications.Contracts;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Routing;

namespace Dekovino.Engagement.Api.Endpoints;

/// <summary>"Custom designs" (Super Admin).</summary>
public static class DesignRequestEndpoints
{
    private const string Path = "engagement/design-requests";

    public static IEndpointRouteBuilder MapDesignRequestEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapApiGroup(Path, "Custom designs").RequireAuthorization(Permissions.SuperAdmin.DesignsView);
        var edit = Permissions.SuperAdmin.DesignsEdit;

        group.MapGet("/", async Task<Ok<PagedResponse<DesignRequestDto>>> (
                DesignRequestService service, [AsParameters] PageRequest page, DesignRequestStatus? status, Guid? designerId, bool? unassigned,
                string? search, CancellationToken cancellationToken) =>
                TypedResults.Ok((await service.SearchAsync(
                    new SearchDesignRequestsQuery(status, designerId, unassigned, search, page.PageNumber, page.PageSize), cancellationToken)).ToResponse()))
            .WithName("SearchDesignRequests");
        group.MapGet("/{id:guid}", async Task<Ok<DesignRequestDto>> (DesignRequestService service, Guid id, CancellationToken cancellationToken) =>
            TypedResults.Ok(await service.GetAsync(id, cancellationToken))).WithName("GetDesignRequest");
        group.MapPost("/", async Task<Created<DesignRequestDto>> (DesignRequestService service, RaiseDesignRequest request, CancellationToken cancellationToken) =>
            {
                var created = await service.RaiseAsync(request, cancellationToken);
                return TypedResults.Created(ApiRouteExtensions.ApiPath($"{Path}/{created.Id}"), created);
            })
            .WithValidation<RaiseDesignRequest>().RequireAuthorization(Permissions.SuperAdmin.DesignsAdd).WithName("RaiseDesignRequest");
        group.MapPut("/{id:guid}/designer", async Task<Ok<DesignRequestDto>> (
                DesignRequestService service, Guid id, AssignDesignerRequest request, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.AssignAsync(id, request, cancellationToken)))
            .WithValidation<AssignDesignerRequest>().RequireAuthorization(edit).WithName("AssignDesigner");
        group.MapPost("/{id:guid}/status", async Task<Ok<DesignRequestDto>> (
                DesignRequestService service, Guid id, ChangeDesignStatusRequest request, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.ChangeStatusAsync(id, request, cancellationToken)))
            .WithValidation<ChangeDesignStatusRequest>().RequireAuthorization(edit).WithName("ChangeDesignRequestStatus")
            .WithSummary("Admin status change; Delivered needs the designer's final image.");
        group.MapPost("/{id:guid}/reminders", async Task<Ok<LoggedNotice>> (
                DesignRequestService service, Guid id, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.RemindDesignerAsync(id, cancellationToken)))
            .RequireAuthorization(edit).WithName("RemindDesigner")
            .WithSummary("Log designer reminder: notifies the assigned designer (WhatsApp, email, push).");
        return app;
    }
}

/// <summary>"Enquiries" (Super Admin view; clients reply).</summary>
public static class EnquiryEndpoints
{
    private const string Path = "engagement/enquiries";

    public static IEndpointRouteBuilder MapEnquiryEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapApiGroup(Path, "Enquiries").RequireAuthorization(Permissions.SuperAdmin.EnquiriesView);
        var edit = Permissions.SuperAdmin.EnquiriesEdit;

        group.MapGet("/", async Task<Ok<PagedResponse<EnquiryDto>>> (
                EnquiryService service, [AsParameters] PageRequest page, Guid? clientId, EnquiryStatus? status, bool? openOnly, string? search,
                CancellationToken cancellationToken) =>
                TypedResults.Ok((await service.SearchAsync(
                    new SearchEnquiriesQuery(clientId, status, openOnly, search, page.PageNumber, page.PageSize), cancellationToken)).ToResponse()))
            .WithName("SearchEnquiries");
        group.MapGet("/{id:guid}", async Task<Ok<EnquiryDto>> (EnquiryService service, Guid id, CancellationToken cancellationToken) =>
            TypedResults.Ok(await service.GetAsync(id, cancellationToken))).WithName("GetEnquiry");
        group.MapPost("/", async Task<Created<EnquiryDto>> (EnquiryService service, RaiseEnquiryRequest request, CancellationToken cancellationToken) =>
            {
                var created = await service.RaiseAsync(request, cancellationToken);
                return TypedResults.Created(ApiRouteExtensions.ApiPath($"{Path}/{created.Id}"), created);
            })
            .WithValidation<RaiseEnquiryRequest>().RequireAuthorization(Permissions.SuperAdmin.EnquiriesAdd).WithName("RaiseEnquiry");
        group.MapPost("/{id:guid}/reply", async Task<Ok<EnquiryDto>> (EnquiryService service, Guid id, ReplyEnquiryRequest request, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.ReplyAsync(id, request, cancellationToken)))
            .WithValidation<ReplyEnquiryRequest>().RequireAuthorization(edit).WithName("ReplyEnquiry");
        group.MapPost("/{id:guid}/close", async Task<Ok<EnquiryDto>> (EnquiryService service, Guid id, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.CloseAsync(id, cancellationToken)))
            .RequireAuthorization(edit).WithName("CloseEnquiry");
        return app;
    }
}
