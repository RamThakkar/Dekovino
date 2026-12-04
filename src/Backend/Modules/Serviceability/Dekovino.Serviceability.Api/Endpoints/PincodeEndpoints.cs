using Dekovino.BuildingBlocks.Api.Paging;
using Dekovino.BuildingBlocks.Api.Routing;
using Dekovino.BuildingBlocks.Api.Validation;
using Dekovino.BuildingBlocks.Contracts.Paging;
using Dekovino.BuildingBlocks.Security.Permissions;
using Dekovino.Serviceability.Application.Pincodes;
using Dekovino.Serviceability.Application.Pincodes.Contracts;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Routing;

namespace Dekovino.Serviceability.Api.Endpoints;

/// <summary>
/// Minimal-API endpoints for pincode serviceability. Thin HTTP adapters: input
/// validation runs in <see cref="ValidationFilter{T}"/>, errors become
/// ProblemDetails in the global handler, and the application service holds the
/// business logic.
/// </summary>
public static class PincodeEndpoints
{
    private const string Path = "serviceability/pincodes";

    public static IEndpointRouteBuilder MapPincodeEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app
            .MapApiGroup(Path, "Pincodes")
            // Authorization enforced server-side via the permission catalogue.
            .RequireAuthorization(Permissions.SuperAdmin.PincodesView);

        group.MapGet("/", SearchAsync)
            .WithName("SearchPincodes")
            .WithSummary("Search serviceable pincodes with paging and filters.");

        group.MapGet("/{code}", GetByCodeAsync)
            .WithName("GetPincodeByCode")
            .WithSummary("Get a single serviceable pincode by code.");

        group.MapPost("/", RegisterAsync).RequireAuthorization(Permissions.SuperAdmin.PincodesAdd)
            .WithValidation<RegisterPincodeRequest>()
            .WithName("RegisterPincode")
            .WithSummary("Register a new serviceable pincode.");

        group.MapPut("/{code}/serviceable", SetServiceableAsync).RequireAuthorization(Permissions.SuperAdmin.PincodesEdit)
            .WithName("SetPincodeServiceable")
            .WithSummary("Mark a pincode serviceable or unserviceable.");

        group.MapDelete("/{code}", RemoveAsync).RequireAuthorization(Permissions.SuperAdmin.PincodesEdit)
            .WithName("RemovePincode")
            .WithSummary("Soft-delete a serviceable pincode.");

        return app;
    }

    private static async Task<Ok<PagedResponse<ServiceablePincodeDto>>> SearchAsync(
        IPincodeService service,
        [AsParameters] PageRequest page,
        string? region,
        bool? serviceableOnly,
        string? search,
        CancellationToken cancellationToken)
    {
        var query = new SearchPincodesQuery(region, serviceableOnly, search, page.PageNumber, page.PageSize);
        var result = await service.SearchAsync(query, cancellationToken);
        return TypedResults.Ok(result.ToResponse());
    }

    private static async Task<Results<Ok<ServiceablePincodeDto>, NotFound>> GetByCodeAsync(
        IPincodeService service,
        string code,
        CancellationToken cancellationToken)
    {
        var dto = await service.GetByCodeAsync(code, cancellationToken);
        return dto is null ? TypedResults.NotFound() : TypedResults.Ok(dto);
    }

    private static async Task<Created<ServiceablePincodeDto>> RegisterAsync(
        IPincodeService service,
        RegisterPincodeRequest request,
        CancellationToken cancellationToken)
    {
        var created = await service.RegisterAsync(request, cancellationToken);
        return TypedResults.Created(ApiRouteExtensions.ApiPath($"{Path}/{created.Code}"), created);
    }

    private static async Task<NoContent> SetServiceableAsync(
        IPincodeService service,
        string code,
        bool isServiceable,
        CancellationToken cancellationToken)
    {
        await service.SetServiceableAsync(code, isServiceable, cancellationToken);
        return TypedResults.NoContent();
    }

    private static async Task<NoContent> RemoveAsync(
        IPincodeService service,
        string code,
        CancellationToken cancellationToken)
    {
        await service.RemoveAsync(code, cancellationToken);
        return TypedResults.NoContent();
    }
}
