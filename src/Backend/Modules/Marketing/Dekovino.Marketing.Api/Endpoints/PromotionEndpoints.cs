using Dekovino.BuildingBlocks.Api.Paging;
using Dekovino.BuildingBlocks.Api.Routing;
using Dekovino.BuildingBlocks.Api.Validation;
using Dekovino.BuildingBlocks.Contracts.Paging;
using Dekovino.Marketing.Application.Promotions;
using Dekovino.Marketing.Domain.Promotions;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Routing;

namespace Dekovino.Marketing.Api.Endpoints;

/// <summary>
/// The same CRUD for both promotion screens ("Promo codes", "Discounted range"),
/// mapped once per <see cref="PromotionKind"/> with its own path and permission.
/// </summary>
public static class PromotionEndpoints
{
    public static IEndpointRouteBuilder MapPromotionEndpoints(
        this IEndpointRouteBuilder app, PromotionKind kind, string path, string tag, string permission)
    {
        var group = app.MapApiGroup(path, tag).RequireAuthorization(permission);
        var prefix = kind.ToString();

        group.MapGet("/", (PromotionService service, [AsParameters] PageRequest page, Guid? clientId, PromotionState? status, string? search,
                CancellationToken cancellationToken) => SearchAsync(service, kind, page, clientId, status, search, cancellationToken))
            .WithName($"Search{prefix}s").WithSummary("List by client, status (Active or Expired) and search over name and code.");

        group.MapGet("/{id:guid}", async Task<Ok<PromotionDto>> (PromotionService service, Guid id, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.GetAsync(kind, id, cancellationToken)))
            .WithName($"Get{prefix}");

        group.MapPost("/", async Task<Created<PromotionDto>> (PromotionService service, SavePromotionRequest request, CancellationToken cancellationToken) =>
            {
                var created = await service.CreateAsync(kind, request, cancellationToken);
                return TypedResults.Created(ApiRouteExtensions.ApiPath($"{path}/{created.Id}"), created);
            })
            .WithValidation<SavePromotionRequest>().WithName($"Create{prefix}");

        group.MapPut("/{id:guid}", async Task<Ok<PromotionDto>> (PromotionService service, Guid id, SavePromotionRequest request, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.UpdateAsync(kind, id, request, cancellationToken)))
            .WithValidation<SavePromotionRequest>().WithName($"Update{prefix}");

        group.MapDelete("/{id:guid}", async Task<NoContent> (PromotionService service, Guid id, CancellationToken cancellationToken) =>
            {
                await service.RemoveAsync(kind, id, cancellationToken);
                return TypedResults.NoContent();
            })
            .WithName($"Remove{prefix}");

        return app;
    }

    private static async Task<Ok<PagedResponse<PromotionDto>>> SearchAsync(
        PromotionService service, PromotionKind kind, PageRequest page, Guid? clientId, PromotionState? status, string? search,
        CancellationToken cancellationToken) =>
        TypedResults.Ok((await service.SearchAsync(
            new SearchPromotionsQuery(kind, clientId, status, search, page.PageNumber, page.PageSize), cancellationToken)).ToResponse());
}
