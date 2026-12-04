using Dekovino.BuildingBlocks.Abstractions.Errors;
using Dekovino.BuildingBlocks.Abstractions.Paging;
using Dekovino.BuildingBlocks.Abstractions.Persistence;
using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Abstractions.Storage;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.Catalogue.Application.Categories;
using Dekovino.Catalogue.Contracts;
using Dekovino.Catalogue.Domain;
using Dekovino.Catalogue.Domain.Brands;
using Dekovino.Catalogue.Domain.Categories;
using Dekovino.Partners.Contracts;
using FluentValidation;
using FluentValidation.Results;
using Microsoft.Extensions.Options;

namespace Dekovino.Catalogue.Application.Brands;

/// <summary>
/// "Brand Management": a client's brands, adding a brand (Pending activation,
/// optional thumbnail) and activating/renewing it. Also serves
/// <see cref="IBrandDirectory"/> for other modules.
/// </summary>
public sealed class BrandService : IBrandDirectory
{
    private readonly IRepository<Brand> _brands;
    private readonly IReadRepository<Category> _categories;
    private readonly ICatalogueUnitOfWork _unitOfWork;
    private readonly IClientDirectory _clients;
    private readonly IFileStorageService _files;
    private readonly ICodeGenerator _codes;
    private readonly IBusinessCalendar _calendar;
    private readonly ICurrentUser _currentUser;
    private readonly CatalogueOptions _options;

    public BrandService(
        IRepository<Brand> brands,
        IReadRepository<Category> categories,
        ICatalogueUnitOfWork unitOfWork,
        IClientDirectory clients,
        IFileStorageService files,
        ICodeGenerator codes,
        IBusinessCalendar calendar,
        ICurrentUser currentUser,
        IOptions<CatalogueOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        _brands = brands;
        _categories = categories;
        _unitOfWork = unitOfWork;
        _clients = clients;
        _files = files;
        _codes = codes;
        _calendar = calendar;
        _currentUser = currentUser;
        _options = options.Value;
    }

    public async Task<PagedResult<BrandDto>> SearchAsync(SearchBrandsQuery query, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(query);
        await EnsureClientAsync(query.ClientId, cancellationToken).ConfigureAwait(false);

        var page = await _brands.PageAsync(new SearchBrandsSpec(query), query.PageNumber, query.PageSize, cancellationToken)
            .ConfigureAwait(false);
        var categories = await CategoryMapAsync(page.Items.SelectMany(b => b.CategoryIds), cancellationToken).ConfigureAwait(false);

        var items = new List<BrandDto>(page.Items.Count);
        foreach (var row in page.Items)
        {
            items.Add(new BrandDto(
                row.Id, row.Code, row.ClientId, row.Name, Categories(row.CategoryIds, categories),
                row.OnboardedOn, row.AccessValidTill, State(row.Status, row.AccessValidTill),
                await ThumbnailUrlAsync(row.ThumbnailKey).ConfigureAwait(false)));
        }

        return new PagedResult<BrandDto>(items, page.TotalCount, page.PageNumber, page.PageSize);
    }

    public async Task<BrandDto> GetAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var brand = await LoadAsync(id, cancellationToken).ConfigureAwait(false);
        var categoryIds = brand.Categories.Select(c => c.CategoryId).ToList();
        var categories = await CategoryMapAsync(categoryIds, cancellationToken).ConfigureAwait(false);

        return new BrandDto(
            brand.Id, brand.Code, brand.ClientId, brand.Name, Categories(categoryIds, categories),
            brand.OnboardedOn, brand.AccessValidTill, brand.AccessState(_calendar.Today),
            await ThumbnailUrlAsync(brand.ThumbnailKey).ConfigureAwait(false));
    }

    public async Task<BrandDto> RegisterAsync(Guid clientId, RegisterBrandRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        await EnsureClientAsync(clientId, cancellationToken).ConfigureAwait(false);

        if (await _brands.AnyAsync(new BrandNameTakenSpec(clientId, request.Name), cancellationToken).ConfigureAwait(false))
        {
            throw new ConflictException($"This client already has a brand named '{request.Name.Trim()}'.", CatalogueErrors.BrandNameTaken);
        }

        var wanted = request.CategoryIds.Distinct().ToList();
        var active = await _categories.ListAsync(new CategoriesSpec(includeInactive: false, wanted), cancellationToken).ConfigureAwait(false);
        if (active.Count != wanted.Count)
        {
            throw new ValidationException([new ValidationFailure("CategoryIds", "One or more categories do not exist or are inactive.")
            {
                ErrorCode = CatalogueErrors.UnknownCategory,
            }]);
        }

        var code = await _codes.NextAsync(CatalogueCodeKinds.Brand, cancellationToken).ConfigureAwait(false);
        var brand = Brand.Register(code, clientId, request.Name, wanted, request.OnboardedOn, request.AccessValidTill);

        string? thumbnail = null;
        if (!string.IsNullOrWhiteSpace(request.ThumbnailUploadKey))
        {
            var owner = _currentUser.UserId ?? throw new InvalidOperationException("Uploads require a signed-in user.");
            thumbnail = (await _files.CommitUploadAsync(_options.BrandThumbnailPurpose, request.ThumbnailUploadKey, owner, cancellationToken)
                .ConfigureAwait(false)).Key;
            brand.ReplaceThumbnail(thumbnail);
        }

        await _brands.AddAsync(brand, cancellationToken).ConfigureAwait(false);
        try
        {
            await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        }
        catch when (thumbnail is not null)
        {
            await _files.DeleteAsync(thumbnail, CancellationToken.None).ConfigureAwait(false);
            throw;
        }

        return await GetAsync(brand.Id, cancellationToken).ConfigureAwait(false);
    }

    public async Task<BrandDto> ActivateAsync(Guid id, ActivateBrandRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var brand = await LoadAsync(id, cancellationToken).ConfigureAwait(false);
        brand.Activate(request.AccessValidTill, _calendar.Today);
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        return await GetAsync(id, cancellationToken).ConfigureAwait(false);
    }

    public Task<IReadOnlyList<BrandRef>> GetAsync(
        Guid clientId,
        IReadOnlyCollection<Guid> brandIds,
        CancellationToken cancellationToken = default) =>
        brandIds.Count == 0
            ? Task.FromResult<IReadOnlyList<BrandRef>>([])
            : _brands.ListAsync(new BrandRefsSpec(clientId, brandIds, null), cancellationToken);

    public Task<IReadOnlyList<BrandRef>> FindByNamesAsync(
        Guid clientId,
        IReadOnlyCollection<string> names,
        CancellationToken cancellationToken = default) =>
        names.Count == 0
            ? Task.FromResult<IReadOnlyList<BrandRef>>([])
            : _brands.ListAsync(new BrandRefsSpec(clientId, null, names), cancellationToken);

    private BrandAccessState State(BrandStatus status, DateOnly validTill) =>
        status == BrandStatus.PendingActivation ? BrandAccessState.PendingActivation
        : validTill < _calendar.Today ? BrandAccessState.Expired
        : BrandAccessState.Active;

    private async Task<Uri?> ThumbnailUrlAsync(string? key) =>
        key is null ? null : await _files.GetDownloadUrlAsync(key).ConfigureAwait(false);

    private static List<CategoryDto> Categories(IEnumerable<Guid> ids, Dictionary<Guid, CategoryDto> map) =>
        ids.Where(map.ContainsKey).Select(id => map[id]).OrderBy(c => c.SortOrder).ThenBy(c => c.Name, StringComparer.OrdinalIgnoreCase).ToList();

    private async Task<Dictionary<Guid, CategoryDto>> CategoryMapAsync(IEnumerable<Guid> ids, CancellationToken cancellationToken)
    {
        var distinct = ids.Distinct().ToList();
        if (distinct.Count == 0)
        {
            return [];
        }

        var found = await _categories.ListAsync(new CategoriesSpec(includeInactive: true, distinct), cancellationToken).ConfigureAwait(false);
        return found.ToDictionary(c => c.Id);
    }

    private async Task<Brand> LoadAsync(Guid id, CancellationToken cancellationToken) =>
        await _brands.GetByIdAsync(id, cancellationToken).ConfigureAwait(false)
        ?? throw new NotFoundException($"Brand {id} was not found.", CatalogueErrors.BrandNotFound);

    private async Task EnsureClientAsync(Guid clientId, CancellationToken cancellationToken)
    {
        if (await _clients.FindAsync(clientId, cancellationToken).ConfigureAwait(false) is null)
        {
            throw new NotFoundException($"Client {clientId} was not found.", CatalogueErrors.ClientNotFound);
        }
    }
}
