using Dekovino.BuildingBlocks.Abstractions.Errors;
using Dekovino.BuildingBlocks.Abstractions.Paging;
using Dekovino.BuildingBlocks.Abstractions.Persistence;
using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Abstractions.Specifications;
using Dekovino.BuildingBlocks.Abstractions.Storage;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.Catalogue.Contracts;
using Dekovino.Engagement.Domain;
using Dekovino.Engagement.Domain.Designs;
using FluentValidation;
using Microsoft.Extensions.Options;

namespace Dekovino.Engagement.Application.Designs;

/// <summary>A sample room of the scene library (the designer's view: drafts included).</summary>
public sealed record RoomSceneDto(
    Guid Id,
    string Code,
    string Name,
    string RoomType,
    Uri ImageUrl,
    bool IsPublished,
    DateTimeOffset? PublishedAtUtc,
    IReadOnlyList<Hotspot> Hotspots,
    DateTimeOffset UpdatedAtUtc);

/// <summary>A published sample room as the storefront shows it (anyone, no sign-in).</summary>
public sealed record StoreSceneDto(Guid Id, string Name, string RoomType, Uri ImageUrl, IReadOnlyList<Hotspot> Hotspots);

/// <summary>
/// Create a scene: the photo (upload purpose scene-image), its name and room type. Hotspots
/// are drawn next, on the saved scene.
/// </summary>
public sealed record CreateRoomSceneRequest(string Name, string RoomType, string ImageUploadKey);

/// <summary>Rename the scene, change its type, or replace the photo (<see cref="ImageUploadKey"/> optional).</summary>
public sealed record UpdateRoomSceneRequest(string Name, string RoomType, string? ImageUploadKey);

public sealed record SearchRoomScenesQuery(string? Search, bool? Published, int PageNumber, int PageSize);

public sealed class CreateRoomSceneRequestValidator : AbstractValidator<CreateRoomSceneRequest>
{
    public CreateRoomSceneRequestValidator()
    {
        RuleFor(x => x.Name).NotEmpty().MaximumLength(RoomScene.NameMaxLength);
        RuleFor(x => x.RoomType).NotEmpty().MaximumLength(RoomScene.RoomTypeMaxLength);
        RuleFor(x => x.ImageUploadKey).NotEmpty().WithMessage("Upload the room photo first.").MaximumLength(RoomScene.FileKeyMaxLength);
    }
}

public sealed class UpdateRoomSceneRequestValidator : AbstractValidator<UpdateRoomSceneRequest>
{
    public UpdateRoomSceneRequestValidator()
    {
        RuleFor(x => x.Name).NotEmpty().MaximumLength(RoomScene.NameMaxLength);
        RuleFor(x => x.RoomType).NotEmpty().MaximumLength(RoomScene.RoomTypeMaxLength);
        RuleFor(x => x.ImageUploadKey).MaximumLength(RoomScene.FileKeyMaxLength);
    }
}

internal sealed class SearchRoomScenesSpec : Specification<RoomScene>
{
    public SearchRoomScenesSpec(SearchRoomScenesQuery query)
    {
        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = query.Search.Trim();
            AddCriteria(s => s.Name.Contains(term) || s.Code.Contains(term) || s.RoomType.Contains(term));
        }

        if (query.Published is { } published)
        {
            AddCriteria(s => s.IsPublished == published);
        }

        AddOrderByDescending(s => s.ModifiedAtUtc ?? s.CreatedAtUtc);
        AddOrderBy(s => s.Id);
        ApplyNoTracking();
        ApplyPaging(query.PageNumber, query.PageSize);
    }
}

internal sealed class PublishedRoomScenesSpec : Specification<RoomScene>
{
    public PublishedRoomScenesSpec()
    {
        AddCriteria(s => s.IsPublished);
        AddOrderBy(s => s.RoomType);
        AddOrderBy(s => s.Name);
        AddOrderBy(s => s.Id);
        ApplyNoTracking();
    }
}

internal sealed class AllRoomScenesSpec : Specification<RoomScene>
{
    public AllRoomScenesSpec() => ApplyNoTracking();
}

/// <summary>
/// The scene library: sample rooms the designer uploads, outlines and publishes. Published
/// scenes are the storefront visualizer's rooms for every visitor. A customer's own room stays
/// on their design request and is never listed here.
/// </summary>
public sealed class RoomSceneService
{
    /// <summary>The storefront shows at most this many published rooms.</summary>
    public const int MaxPublished = 200;

    private readonly IRepository<RoomScene> _scenes;
    private readonly IEngagementUnitOfWork _unitOfWork;
    private readonly IFileStorageService _files;
    private readonly ICodeGenerator _codes;
    private readonly IClock _clock;
    private readonly ICurrentUser _currentUser;
    private readonly IStoreCatalogue _store;
    private readonly EngagementOptions _options;

    public RoomSceneService(
        IRepository<RoomScene> scenes,
        IEngagementUnitOfWork unitOfWork,
        IFileStorageService files,
        ICodeGenerator codes,
        IClock clock,
        ICurrentUser currentUser,
        IStoreCatalogue store,
        IOptions<EngagementOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        _scenes = scenes;
        _unitOfWork = unitOfWork;
        _files = files;
        _codes = codes;
        _clock = clock;
        _currentUser = currentUser;
        _store = store;
        _options = options.Value;
    }

    public async Task<PagedResult<RoomSceneDto>> SearchAsync(SearchRoomScenesQuery query, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(query);
        var page = await _scenes.PageAsync(new SearchRoomScenesSpec(query), query.PageNumber, query.PageSize, cancellationToken).ConfigureAwait(false);
        var items = new List<RoomSceneDto>(page.Items.Count);
        foreach (var scene in page.Items)
        {
            items.Add(await ToDtoAsync(scene).ConfigureAwait(false));
        }

        return new PagedResult<RoomSceneDto>(items, page.TotalCount, page.PageNumber, page.PageSize);
    }

    public async Task<RoomSceneDto> GetAsync(Guid id, CancellationToken cancellationToken = default) =>
        await ToDtoAsync(await LoadAsync(id, cancellationToken).ConfigureAwait(false)).ConfigureAwait(false);

    /// <summary>The room and surface types already used, so the designer picks the same words again.</summary>
    public async Task<SceneVocabularyDto> VocabularyAsync(CancellationToken cancellationToken = default)
    {
        var scenes = await _scenes.ListAsync(new AllRoomScenesSpec(), cancellationToken).ConfigureAwait(false);
        static List<string> Distinct(IEnumerable<string?> values) =>
            values.Where(v => !string.IsNullOrWhiteSpace(v)).Select(v => v!.Trim())
                .GroupBy(v => v, StringComparer.OrdinalIgnoreCase).Select(g => g.First())
                .Order(StringComparer.OrdinalIgnoreCase).ToList();
        return new SceneVocabularyDto(
            Distinct(scenes.Select(s => s.RoomType)),
            Distinct(scenes.SelectMany(s => s.Hotspots).Select(h => h.SurfaceType)));
    }

    public async Task<RoomSceneDto> CreateAsync(CreateRoomSceneRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var code = await _codes.NextAsync(EngagementCodeKinds.RoomScene, cancellationToken).ConfigureAwait(false);
        var image = await CommitAsync(request.ImageUploadKey, cancellationToken).ConfigureAwait(false);
        var scene = RoomScene.Create(code, request.Name, request.RoomType, image);
        await _scenes.AddAsync(scene, cancellationToken).ConfigureAwait(false);
        await SaveOrDeleteAsync(image, cancellationToken).ConfigureAwait(false);
        return await ToDtoAsync(scene).ConfigureAwait(false);
    }

    public async Task<RoomSceneDto> UpdateAsync(Guid id, UpdateRoomSceneRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var scene = await LoadAsync(id, cancellationToken).ConfigureAwait(false);
        var previous = scene.ImageKey;
        var image = string.IsNullOrWhiteSpace(request.ImageUploadKey) ? null : await CommitAsync(request.ImageUploadKey, cancellationToken).ConfigureAwait(false);
        scene.Change(request.Name, request.RoomType, image);
        await SaveOrDeleteAsync(image, cancellationToken).ConfigureAwait(false);
        if (image is not null)
        {
            await _files.DeleteAsync(previous, CancellationToken.None).ConfigureAwait(false);
        }

        return await ToDtoAsync(scene).ConfigureAwait(false);
    }

    /// <summary>Saves the hotspots (and, with <paramref name="publish"/>, shows the scene on the storefront).</summary>
    public async Task<RoomSceneDto> SaveHotspotsAsync(Guid id, SaveHotspotsRequest request, bool publish, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var scene = await LoadAsync(id, cancellationToken).ConfigureAwait(false);
        await EnsureProductsExistAsync(DesignScene.ProductsOf(request.Hotspots), cancellationToken).ConfigureAwait(false);
        scene.SetHotspots(request.Hotspots);
        if (publish)
        {
            scene.Publish(_clock.UtcNow);
        }

        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        return await ToDtoAsync(scene).ConfigureAwait(false);
    }

    public async Task<RoomSceneDto> UnpublishAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var scene = await LoadAsync(id, cancellationToken).ConfigureAwait(false);
        scene.Unpublish();
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        return await ToDtoAsync(scene).ConfigureAwait(false);
    }

    /// <summary>Removes the scene and its photo. Customers' saved visualizations of it stay on their devices only.</summary>
    public async Task RemoveAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var scene = await LoadAsync(id, cancellationToken).ConfigureAwait(false);
        _scenes.Remove(scene);
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        await _files.DeleteAsync(scene.ImageKey, CancellationToken.None).ConfigureAwait(false);
    }

    /// <summary>The storefront's rooms: every published scene, grouped by room type.</summary>
    public async Task<IReadOnlyList<StoreSceneDto>> PublishedAsync(CancellationToken cancellationToken = default)
    {
        var scenes = await _scenes.ListAsync(new PublishedRoomScenesSpec(), cancellationToken).ConfigureAwait(false);
        var result = new List<StoreSceneDto>(Math.Min(scenes.Count, MaxPublished));
        foreach (var scene in scenes.Take(MaxPublished))
        {
            result.Add(new StoreSceneDto(scene.Id, scene.Name, scene.RoomType, await _files.GetDownloadUrlAsync(scene.ImageKey).ConfigureAwait(false), scene.Hotspots));
        }

        return result;
    }

    private async Task EnsureProductsExistAsync(IEnumerable<Guid> productIds, CancellationToken cancellationToken)
    {
        var ids = productIds.Where(g => g != Guid.Empty).Distinct().ToList();
        if (ids.Count > 0 && (await _store.FindProductsAsync(ids, cancellationToken).ConfigureAwait(false)).Count < ids.Count)
        {
            throw new DomainException("A chosen design is no longer in the catalogue. Choose another one.", EngagementErrors.InvalidScene);
        }
    }

    private async Task<RoomSceneDto> ToDtoAsync(RoomScene s) => new(
        s.Id, s.Code, s.Name, s.RoomType, await _files.GetDownloadUrlAsync(s.ImageKey).ConfigureAwait(false), s.IsPublished, s.PublishedAtUtc,
        s.Hotspots, s.ModifiedAtUtc ?? s.CreatedAtUtc);

    private async Task<string> CommitAsync(string uploadKey, CancellationToken cancellationToken)
    {
        var owner = _currentUser.UserId ?? throw new InvalidOperationException("Uploads require a signed-in user.");
        return (await _files.CommitUploadAsync(_options.SceneImagePurpose, uploadKey, owner, cancellationToken).ConfigureAwait(false)).Key;
    }

    private async Task SaveOrDeleteAsync(string? newFile, CancellationToken cancellationToken)
    {
        try
        {
            await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        }
        catch when (newFile is not null)
        {
            await _files.DeleteAsync(newFile, CancellationToken.None).ConfigureAwait(false);
            throw;
        }
    }

    private async Task<RoomScene> LoadAsync(Guid id, CancellationToken cancellationToken) =>
        await _scenes.GetByIdAsync(id, cancellationToken).ConfigureAwait(false)
        ?? throw new NotFoundException($"Scene {id} was not found.", EngagementErrors.SceneNotFound);
}

/// <summary>Words already used for room and surface types (suggestions while typing).</summary>
public sealed record SceneVocabularyDto(IReadOnlyList<string> RoomTypes, IReadOnlyList<string> SurfaceTypes);
