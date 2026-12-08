using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Api.Routing;
using Dekovino.BuildingBlocks.Api.Validation;
using Dekovino.BuildingBlocks.Security.Permissions;
using Dekovino.Engagement.Application.Designs;
using Dekovino.Engagement.Application.Enquiries;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Routing;

namespace Dekovino.Engagement.Api.Endpoints;

/// <summary>Customer app: "Ask about this product" (enquiries) and "Raise custom design".</summary>
public static class CustomerPortalEndpoints
{
    private const string Tag = "Customer app";

    public static IEndpointRouteBuilder MapEngagementCustomerPortalEndpoints(this IEndpointRouteBuilder app)
    {
        var enquiries = app.MapApiGroup("customer/enquiries", Tag).RequireAuthorization(Permissions.EndUser.EnquiriesManage);
        enquiries.MapGet("/", async Task<Ok<IReadOnlyList<EnquiryDto>>> (EnquiryService service, ICurrentUser user, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.ListForCustomerAsync(user.RequireUserId(), cancellationToken)))
            .WithName("GetCustomerEnquiries").WithSummary("My enquiries, newest first, with the company's answer.");
        enquiries.MapGet("/{id:guid}", async Task<Ok<EnquiryDto>> (EnquiryService service, ICurrentUser user, Guid id, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.GetForCustomerAsync(user.RequireUserId(), id, cancellationToken)))
            .WithName("GetCustomerEnquiry");
        enquiries.MapPost("/", async Task<Ok<EnquiryDto>> (
                EnquiryService service, ICurrentUser user, CustomerEnquiryRequest request, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.RaiseForCustomerAsync(user.RequireUserId(), request, cancellationToken)))
            .WithValidation<CustomerEnquiryRequest>().WithName("RaiseCustomerEnquiry")
            .WithSummary("Ask about a design: goes to its company (prefilled with your name, mobile and the design); status Awaiting update.");

        var designs = app.MapApiGroup("customer/design-requests", Tag).RequireAuthorization(Permissions.EndUser.DesignsManage);
        designs.MapGet("/", async Task<Ok<IReadOnlyList<DesignRequestDto>>> (DesignRequestService service, ICurrentUser user, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.ListForCustomerAsync(user.RequireUserId(), cancellationToken)))
            .WithName("GetCustomerDesignRequests").WithSummary("My custom design requests and their status (the final image once delivered).");
        designs.MapGet("/{id:guid}", async Task<Ok<DesignRequestDto>> (
                DesignRequestService service, ICurrentUser user, Guid id, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.GetForCustomerAsync(user.RequireUserId(), id, cancellationToken)))
            .WithName("GetCustomerDesignRequest");
        designs.MapPut("/{id:guid}/looks", async Task<Ok<DesignRequestDto>> (
                DesignRequestService service, ICurrentUser user, Guid id, SaveLooksRequest request, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.SaveLooksAsync(user.RequireUserId(), id, request, cancellationToken)))
            .WithValidation<SaveLooksRequest>().WithName("SaveCustomerDesignLooks")
            .WithSummary("Save versions of my returned room: the design on each hotspot.");
        designs.MapPost("/", async Task<Ok<DesignRequestDto>> (
                DesignRequestService service, ICurrentUser user, CustomerDesignRequest request, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.RaiseForCustomerAsync(user.RequireUserId(), request, cancellationToken)))
            .WithValidation<CustomerDesignRequest>().WithName("RaiseCustomerDesignRequest")
            .WithSummary("Raise a custom design with a purchased package (used up); the room photo is uploaded with purpose design-reference.");
        return app;
    }
}
