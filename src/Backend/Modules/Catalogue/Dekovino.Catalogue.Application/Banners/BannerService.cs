using Dekovino.BuildingBlocks.Abstractions.Errors;
using Dekovino.BuildingBlocks.Abstractions.Paging;
using Dekovino.BuildingBlocks.Abstractions.Persistence;
using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Abstractions.Storage;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.Catalogue.Domain;
using Dekovino.Catalogue.Domain.Banners;
using Microsoft.Extensions.Options;

namespace Dekovino.Catalogue.Application.Banners;

/// <summary>The Banners screen: list in display order, create, edit, remove (soft).</summary>
public sealed class BannerService
{
    private readonly IRepository<Banner> _banners;
    private readonly ICatalogueUnitOfWork _unitOfWork;
    private readonly IFileStorageService _files;
    private readonly ICodeGenerator _codes;
    private readonly IBusinessCalendar _calendar;
    private readonly ICurrentUser _currentUser;
    private readonly CatalogueOptions _options;

    public BannerService(
        IRepository<Banner> banners,
        ICatalogueUnitOfWork unitOfWork,
        IFileStorageService files,
        ICodeGenerator codes,
        IBusinessCalendar calendar,
        ICurrentUser currentUser,
        IOptions<CatalogueOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        _banners = banners;
        _unitOfWork = unitOfWork;
        _files = files;
        _codes = codes;
        _calendar = calendar;
        _currentUser = currentUser;
        _options = options.Value;
    }

    public async Task<PagedResult<BannerDto>> SearchAsync(SearchBannersQuery query, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(query);
        var page = await _banners.PageAsync(new SearchBannersSpec(query, _calendar.Today), query.PageNumber, query.PageSize, cancellationToken)
            .ConfigureAwait(false);

        var items = new List<BannerDto>(page.Items.Count);
        foreach (var banner in page.Items)
        {
            items.Add(await ToDtoAsync(banner).ConfigureAwait(false));
        }

        return new PagedResult<BannerDto>(items, page.TotalCount, page.PageNumber, page.PageSize);
    }

    public async Task<BannerDto> GetAsync(Guid id, CancellationToken cancellationToken = default) =>
        await ToDtoAsync(await LoadAsync(id, cancellationToken).ConfigureAwait(false)).ConfigureAwait(false);

    public async Task<BannerDto> CreateAsync(SaveBannerRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        if (string.IsNullOrWhiteSpace(request.ImageUploadKey))
        {
            throw new BadRequestException("Upload the banner image first.", CatalogueErrors.Required);
        }

        var details = Details(request);
        var code = await _codes.NextAsync(CatalogueCodeKinds.Banner, cancellationToken).ConfigureAwait(false);
        var image = await CommitAsync(request.ImageUploadKey, cancellationToken).ConfigureAwait(false);
        var banner = Banner.Create(code, details, image, _calendar.Today);

        await _banners.AddAsync(banner, cancellationToken).ConfigureAwait(false);
        await SaveOrDeleteAsync(image, cancellationToken).ConfigureAwait(false);
        return await ToDtoAsync(banner).ConfigureAwait(false);
    }

    public async Task<BannerDto> UpdateAsync(Guid id, SaveBannerRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var banner = await LoadAsync(id, cancellationToken).ConfigureAwait(false);
        banner.Update(Details(request), _calendar.Today);

        string? image = null;
        string? replaced = null;
        if (!string.IsNullOrWhiteSpace(request.ImageUploadKey))
        {
            image = await CommitAsync(request.ImageUploadKey, cancellationToken).ConfigureAwait(false);
            replaced = banner.ReplaceImage(image);
        }

        await SaveOrDeleteAsync(image, cancellationToken).ConfigureAwait(false);
        if (replaced is not null)
        {
            await _files.DeleteAsync(replaced, CancellationToken.None).ConfigureAwait(false);
        }

        return await ToDtoAsync(banner).ConfigureAwait(false);
    }

    public async Task RemoveAsync(Guid id, CancellationToken cancellationToken = default)
    {
        _banners.Remove(await LoadAsync(id, cancellationToken).ConfigureAwait(false));
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
    }

    private BannerDetails Details(SaveBannerRequest r) => new(
        r.Name, r.Description,
        string.IsNullOrWhiteSpace(r.ActionLabel) ? _options.DefaultBannerAction : r.ActionLabel,
        r.Link, r.Sequence, r.ExpiresOn, r.Status);

    private async Task<BannerDto> ToDtoAsync(Banner b) => new(
        b.Id, b.Code, b.Name, b.Description, b.ActionLabel, b.Link, b.Sequence, b.ExpiresOn, b.State(_calendar.Today),
        await _files.GetDownloadUrlAsync(b.ImageKey).ConfigureAwait(false), b.ModifiedAtUtc ?? b.CreatedAtUtc);

    private async Task<string> CommitAsync(string uploadKey, CancellationToken cancellationToken)
    {
        var owner = _currentUser.UserId ?? throw new InvalidOperationException("Uploads require a signed-in user.");
        return (await _files.CommitUploadAsync(_options.BannerImagePurpose, uploadKey, owner, cancellationToken).ConfigureAwait(false)).Key;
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

    private async Task<Banner> LoadAsync(Guid id, CancellationToken cancellationToken) =>
        await _banners.GetByIdAsync(id, cancellationToken).ConfigureAwait(false)
        ?? throw new NotFoundException($"Banner {id} was not found.", CatalogueErrors.BannerNotFound);
}
