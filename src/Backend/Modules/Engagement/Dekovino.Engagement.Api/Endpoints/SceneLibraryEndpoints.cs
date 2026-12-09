using Dekovino.BuildingBlocks.Api.Paging;
using Dekovino.BuildingBlocks.Api.Routing;
using Dekovino.BuildingBlocks.Api.Validation;
using Dekovino.BuildingBlocks.Contracts.Paging;
using Dekovino.BuildingBlocks.Security.Permissions;
using Dekovino.Engagement.Application.Designs;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Routing;

namespace Dekovino.Engagement.Api.Endpoints;

/// <summary>
/// The scene library: the designer's sample rooms (upload, draw hotspots, publish), and the
/// published ones for the storefront visualizer (anyone, no sign-in).
/// </summary>
public static class SceneLibraryEndpoints
{
    private const string Path = "designer/scenes";

    public static IEndpointRouteBuilder MapSceneLibraryEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapApiGroup(Path, "Scene library").RequireAuthorization(Permissions.Designer.ScenesEdit);

        group.MapGet("/", async Task<Ok<PagedResponse<RoomSceneDto>>> (
                RoomSceneService service, [AsParameters] PageRequest page, string? search, bool? published, CancellationToken cancellationToken) =>
                TypedResults.Ok((await service.SearchAsync(new SearchRoomScenesQuery(search, published, page.PageNumber, page.PageSize), cancellationToken)).ToResponse()))
            .WithName("SearchScenes").WithSummary("Sample rooms, drafts included, most recently changed first.");
        group.MapGet("/vocabulary", async Task<Ok<SceneVocabularyDto>> (RoomSceneService service, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.VocabularyAsync(cancellationToken)))
            .WithName("SceneVocabulary").WithSummary("Room and surface types already used (suggestions while typing).");
        group.MapGet("/{id:guid}", async Task<Ok<RoomSceneDto>> (RoomSceneService service, Guid id, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.GetAsync(id, cancellationToken)))
            .WithName("GetScene");
        group.MapPost("/", async Task<Created<RoomSceneDto>> (RoomSceneService service, CreateRoomSceneRequest request, CancellationToken cancellationToken) =>
            {
                var scene = await service.CreateAsync(request, cancellationToken);
                return TypedResults.Created(ApiRouteExtensions.ApiPath($"{Path}/{scene.Id}"), scene);
            })
            .WithValidation<CreateRoomSceneRequest>().WithName("CreateScene")
            .WithSummary("A new draft scene: the room photo (upload purpose scene-image), a name and a room type.");
        group.MapPut("/{id:guid}", async Task<Ok<RoomSceneDto>> (RoomSceneService service, Guid id, UpdateRoomSceneRequest request, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.UpdateAsync(id, request, cancellationToken)))
            .WithValidation<UpdateRoomSceneRequest>().WithName("UpdateScene").WithSummary("Rename, change the room type or replace the photo.");
        group.MapPut("/{id:guid}/hotspots", async Task<Ok<RoomSceneDto>> (RoomSceneService service, Guid id, SaveHotspotsRequest request, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.SaveHotspotsAsync(id, request, publish: false, cancellationToken)))
            .WithValidation<SaveHotspotsRequest>().WithName("SaveSceneHotspots").WithSummary("Save the hotspots (a published scene shows the change at once).");
        group.MapPost("/{id:guid}/publish", async Task<Ok<RoomSceneDto>> (RoomSceneService service, Guid id, SaveHotspotsRequest request, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.SaveHotspotsAsync(id, request, publish: true, cancellationToken)))
            .WithValidation<SaveHotspotsRequest>().WithName("PublishScene")
            .WithSummary("Save the hotspots and show the scene to every storefront visitor (needs at least one hotspot).");
        group.MapPost("/{id:guid}/unpublish", async Task<Ok<RoomSceneDto>> (RoomSceneService service, Guid id, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.UnpublishAsync(id, cancellationToken)))
            .WithName("UnpublishScene").WithSummary("Take the scene off the storefront (it stays as a draft).");
        group.MapDelete("/{id:guid}", async Task<NoContent> (RoomSceneService service, Guid id, CancellationToken cancellationToken) =>
            {
                await service.RemoveAsync(id, cancellationToken);
                return TypedResults.NoContent();
            })
            .WithName("RemoveScene");

        app.MapApiGroup("store/scenes", "Storefront").AllowAnonymous()
            .MapGet("/", async Task<Ok<IReadOnlyList<StoreSceneDto>>> (RoomSceneService service, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.PublishedAsync(cancellationToken)))
            .WithName("GetStoreScenes").WithSummary("The visualizer's sample rooms: every published scene with its hotspots.");
        return app;
    }
}
