using Dekovino.BuildingBlocks.Api.Paging;
using Dekovino.BuildingBlocks.Api.Routing;
using Dekovino.BuildingBlocks.Api.Validation;
using Dekovino.BuildingBlocks.Contracts.Paging;
using Dekovino.BuildingBlocks.Security.Permissions;
using Dekovino.Partners.Application.Common;
using Dekovino.Partners.Application.Dealers;
using Dekovino.Partners.Domain;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Routing;

namespace Dekovino.Partners.Api.Endpoints;

/// <summary>
/// "Dealer management" (Super Admin): a client's dealers under
/// <c>/api/partners/clients/{clientId}/dealers</c>, single dealers under
/// <c>/api/partners/dealers/{id}</c>.
/// </summary>
public static class DealerEndpoints
{
    private const string Path = "partners/dealers";

    public static IEndpointRouteBuilder MapDealerEndpoints(this IEndpointRouteBuilder app)
    {
        var byClient = app.MapApiGroup("partners/clients/{clientId:guid}/dealers", "Dealers")
            .RequireAuthorization(Permissions.SuperAdmin.DealersView);

        byClient.MapGet("/", SearchAsync).WithName("SearchDealers").WithSummary("List a client's dealers; search by code, name, mobile or dealer code.");
        byClient.MapPost("/", OnboardAsync).RequireAuthorization(Permissions.SuperAdmin.DealersAdd).WithValidation<OnboardDealerRequest>().WithName("OnboardDealer");
        byClient.MapPost("/import", ImportAsync).RequireAuthorization(Permissions.SuperAdmin.DealersAdd).WithValidation<ImportDealersRequest>().WithName("ImportDealers")
            .WithSummary("Create dealers from parsed CSV rows (brands by name): all rows or none.");

        var dealers = app.MapApiGroup(Path, "Dealers").RequireAuthorization(Permissions.SuperAdmin.DealersView);

        dealers.MapGet("/{id:guid}", GetAsync).WithName("GetDealer");
        dealers.MapPut("/{id:guid}", UpdateAsync).RequireAuthorization(Permissions.SuperAdmin.DealersEdit).WithValidation<UpdateDealerRequest>().WithName("UpdateDealer");
        dealers.MapPost("/{id:guid}/renew", RenewAsync).RequireAuthorization(Permissions.SuperAdmin.DealersEdit).WithValidation<RenewAccessRequest>().WithName("RenewDealerAccess");
        dealers.MapPost("/{id:guid}/revoke", RevokeAsync).RequireAuthorization(Permissions.SuperAdmin.DealersEdit).WithName("RevokeDealerAccess");
        dealers.MapPost("/{id:guid}/restore", RestoreAsync).RequireAuthorization(Permissions.SuperAdmin.DealersEdit).WithName("RestoreDealerAccess");
        dealers.MapPut("/{id:guid}/password", SetPasswordAsync).RequireAuthorization(Permissions.SuperAdmin.DealersEdit).WithValidation<SetPasswordRequest>().WithName("SetDealerPassword");
        dealers.MapDelete("/{id:guid}", RemoveAsync).RequireAuthorization(Permissions.SuperAdmin.DealersEdit).WithName("RemoveDealer");

        return app;
    }

    private static async Task<Ok<PagedResponse<DealerSummaryDto>>> SearchAsync(
        DealerService service, Guid clientId, [AsParameters] PageRequest page, string? search, PartnerStatus? status, Guid? brandId,
        CancellationToken cancellationToken) =>
        TypedResults.Ok((await service.SearchAsync(
            new SearchDealersQuery(clientId, search, status, page.PageNumber, page.PageSize, brandId), cancellationToken)).ToResponse());

    private static async Task<Created<DealerDetailDto>> OnboardAsync(
        DealerService service, Guid clientId, OnboardDealerRequest request, CancellationToken cancellationToken)
    {
        var dealer = await service.OnboardAsync(clientId, request, cancellationToken);
        return TypedResults.Created(ApiRouteExtensions.ApiPath($"{Path}/{dealer.Id}"), dealer);
    }

    private static async Task<Ok<ImportResult>> ImportAsync(
        DealerService service, Guid clientId, ImportDealersRequest request, CancellationToken cancellationToken) =>
        TypedResults.Ok(await service.ImportAsync(clientId, request, cancellationToken));

    private static async Task<Ok<DealerDetailDto>> GetAsync(DealerService service, Guid id, CancellationToken cancellationToken) =>
        TypedResults.Ok(await service.GetAsync(id, cancellationToken));

    private static async Task<Ok<DealerDetailDto>> UpdateAsync(DealerService service, Guid id, UpdateDealerRequest request, CancellationToken cancellationToken) =>
        TypedResults.Ok(await service.UpdateAsync(id, request, cancellationToken));

    private static async Task<NoContent> RenewAsync(DealerService service, Guid id, RenewAccessRequest request, CancellationToken cancellationToken)
    {
        await service.RenewAsync(id, request, cancellationToken);
        return TypedResults.NoContent();
    }

    private static async Task<NoContent> RevokeAsync(DealerService service, Guid id, CancellationToken cancellationToken)
    {
        await service.RevokeAsync(id, cancellationToken);
        return TypedResults.NoContent();
    }

    private static async Task<NoContent> RestoreAsync(DealerService service, Guid id, CancellationToken cancellationToken)
    {
        await service.RestoreAsync(id, cancellationToken);
        return TypedResults.NoContent();
    }

    private static async Task<NoContent> SetPasswordAsync(DealerService service, Guid id, SetPasswordRequest request, CancellationToken cancellationToken)
    {
        await service.SetPasswordAsync(id, request, cancellationToken);
        return TypedResults.NoContent();
    }

    private static async Task<NoContent> RemoveAsync(DealerService service, Guid id, CancellationToken cancellationToken)
    {
        await service.RemoveAsync(id, cancellationToken);
        return TypedResults.NoContent();
    }
}
