using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Api.Paging;
using Dekovino.BuildingBlocks.Api.Routing;
using Dekovino.BuildingBlocks.Api.Validation;
using Dekovino.BuildingBlocks.Contracts.Paging;
using Dekovino.BuildingBlocks.Security.Permissions;
using Dekovino.Engagement.Application.Enquiries;
using Dekovino.Engagement.Domain.Enquiries;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Routing;

namespace Dekovino.Engagement.Api.Endpoints;

/// <summary>
/// Client portal: "Customer enquiries". The company answers and closes its own
/// customers' enquiries; enquiries of other clients are never visible (tenant filter).
/// </summary>
public static class ClientPortalEndpoints
{
    public static IEndpointRouteBuilder MapEngagementClientPortalEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapApiGroup("client/enquiries", "Client portal").RequireAuthorization(Permissions.Client.EnquiriesView);
        var edit = Permissions.Client.EnquiriesEdit;

        group.MapGet("/", async Task<Ok<PagedResponse<EnquiryDto>>> (
                EnquiryService service, ICurrentUser user, [AsParameters] PageRequest page, EnquiryStatus? status, bool? openOnly, string? search,
                CancellationToken cancellationToken) =>
                TypedResults.Ok((await service.SearchAsync(
                    new SearchEnquiriesQuery(user.RequireTenantId(), status, openOnly, search, page.PageNumber, page.PageSize), cancellationToken))
                    .ToResponse()))
            .WithName("SearchClientEnquiries").WithSummary("Newest first; filter by status (AwaitingClient, InReview, Answered, Closed) or open only.");
        group.MapGet("/{id:guid}", async Task<Ok<EnquiryDto>> (EnquiryService service, Guid id, CancellationToken cancellationToken) =>
            TypedResults.Ok(await service.GetAsync(id, cancellationToken))).WithName("GetClientEnquiry");
        group.MapPost("/{id:guid}/reply", async Task<Ok<EnquiryDto>> (
                EnquiryService service, Guid id, ReplyEnquiryRequest request, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.ReplyAsync(id, request, cancellationToken)))
            .WithValidation<ReplyEnquiryRequest>().RequireAuthorization(edit).WithName("ReplyClientEnquiry")
            .WithSummary("Save the answer (Engagement:MinAnswerLength characters or more); the enquiry becomes Answered.");
        group.MapPost("/{id:guid}/review", async Task<Ok<EnquiryDto>> (EnquiryService service, Guid id, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.MarkInReviewAsync(id, cancellationToken)))
            .RequireAuthorization(edit).WithName("ReviewClientEnquiry")
            .WithSummary("Mark a new enquiry as In review (the client is looking into it). Any other status is left as it is.");
        group.MapPost("/{id:guid}/close", async Task<Ok<EnquiryDto>> (EnquiryService service, Guid id, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.CloseAsync(id, cancellationToken)))
            .RequireAuthorization(edit).WithName("CloseClientEnquiry");
        return app;
    }
}
