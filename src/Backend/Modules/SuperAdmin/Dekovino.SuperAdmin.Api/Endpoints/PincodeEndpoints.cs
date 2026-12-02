using Dekovino.BuildingBlocks.Contracts.Paging;
using Dekovino.BuildingBlocks.Security.Permissions;
using Dekovino.SuperAdmin.Application.Pincodes;
using Dekovino.SuperAdmin.Application.Pincodes.Contracts;
using FluentValidation;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Routing;

namespace Dekovino.SuperAdmin.Api.Endpoints;

/// <summary>
/// Minimal-API endpoints for pincode serviceability. Thin HTTP adapters: they
/// validate input, call the application service and map results to responses.
/// No business logic lives here.
/// </summary>
public static class PincodeEndpoints
{
    public static IEndpointRouteBuilder MapPincodeEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app
            .MapGroup("/api/super-admin/pincodes")
            .WithTags("Pincodes")
            // Authorization enforced server-side via the permission catalogue.
            .RequireAuthorization(Permissions.SuperAdmin.PincodesManage);

        group.MapGet("/", SearchAsync)
            .WithName("SearchPincodes")
            .WithSummary("Search serviceable pincodes with paging and filters.");

        group.MapGet("/{code}", GetByCodeAsync)
            .WithName("GetPincodeByCode")
            .WithSummary("Get a single serviceable pincode by code.");

        group.MapPost("/", RegisterAsync)
            .WithName("RegisterPincode")
            .WithSummary("Register a new serviceable pincode.");

        group.MapPut("/{code}/serviceable", SetServiceableAsync)
            .WithName("SetPincodeServiceable")
            .WithSummary("Mark a pincode serviceable or unserviceable.");

        group.MapDelete("/{code}", RemoveAsync)
            .WithName("RemovePincode")
            .WithSummary("Soft-delete a serviceable pincode.");

        return app;
    }

    private static async Task<Ok<PagedResponse<ServiceablePincodeDto>>> SearchAsync(
        IPincodeService service,
        string? region,
        bool? serviceableOnly,
        string? search,
        int pageNumber = 1,
        int pageSize = 20,
        CancellationToken cancellationToken = default)
    {
        var query = new SearchPincodesQuery(region, serviceableOnly, search, pageNumber, pageSize);
        var result = await service.SearchAsync(query, cancellationToken);

        // Map the internal domain PagedResult<T> to the shared API wire envelope.
        return TypedResults.Ok(PagedResponse<ServiceablePincodeDto>.Create(
            result.Items,
            result.TotalCount,
            result.PageNumber,
            result.PageSize));
    }

    private static async Task<Results<Ok<ServiceablePincodeDto>, NotFound>> GetByCodeAsync(
        IPincodeService service,
        string code,
        CancellationToken cancellationToken)
    {
        var dto = await service.GetByCodeAsync(code, cancellationToken);
        return dto is null ? TypedResults.NotFound() : TypedResults.Ok(dto);
    }

    private static async Task<Results<Created<ServiceablePincodeDto>, ValidationProblem>> RegisterAsync(
        IPincodeService service,
        IValidator<RegisterPincodeRequest> validator,
        RegisterPincodeRequest request,
        CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return TypedResults.ValidationProblem(validation.ToDictionary());
        }

        var created = await service.RegisterAsync(request, cancellationToken);
        return TypedResults.Created($"/api/super-admin/pincodes/{created.Code}", created);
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
