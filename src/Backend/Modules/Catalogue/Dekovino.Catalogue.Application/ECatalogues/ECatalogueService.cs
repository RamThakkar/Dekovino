using Dekovino.BuildingBlocks.Abstractions.Errors;
using Dekovino.BuildingBlocks.Abstractions.Paging;
using Dekovino.BuildingBlocks.Abstractions.Persistence;
using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Abstractions.Storage;
using Dekovino.Catalogue.Application.Common;
using Dekovino.Catalogue.Domain;
using Dekovino.Catalogue.Domain.Brands;
using Dekovino.Catalogue.Domain.ECatalogues;
using Microsoft.Extensions.Options;

namespace Dekovino.Catalogue.Application.ECatalogues;

/// <summary>
/// "Upload e-catalogue" (upload, list, download) and the catalog table under a
/// brand in Brand Management (catalogues with their product counts).
/// </summary>
public sealed class ECatalogueService
{
    private readonly IRepository<ECatalogue> _catalogues;
    private readonly IReadRepository<Brand> _brands;
    private readonly ICatalogueUnitOfWork _unitOfWork;
    private readonly CatalogueLookup _lookup;
    private readonly IFileStorageService _files;
    private readonly ICodeGenerator _codes;
    private readonly ICurrentUser _currentUser;
    private readonly CatalogueOptions _options;

    public ECatalogueService(
        IRepository<ECatalogue> catalogues,
        IReadRepository<Brand> brands,
        ICatalogueUnitOfWork unitOfWork,
        CatalogueLookup lookup,
        IFileStorageService files,
        ICodeGenerator codes,
        ICurrentUser currentUser,
        IOptions<CatalogueOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        _catalogues = catalogues;
        _brands = brands;
        _unitOfWork = unitOfWork;
        _lookup = lookup;
        _files = files;
        _codes = codes;
        _currentUser = currentUser;
        _options = options.Value;
    }

    public async Task<PagedResult<ECatalogueDto>> SearchAsync(SearchECataloguesQuery query, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(query);
        await _lookup.EnsureClientAsync(query.ClientId, cancellationToken).ConfigureAwait(false);
        var page = await _catalogues.PageAsync(new SearchECataloguesSpec(query), query.PageNumber, query.PageSize, cancellationToken)
            .ConfigureAwait(false);
        var items = await ToDtosAsync(query.ClientId, page.Items, cancellationToken).ConfigureAwait(false);
        return new PagedResult<ECatalogueDto>(items, page.TotalCount, page.PageNumber, page.PageSize);
    }

    /// <summary>Every uploaded catalogue, newest first, optionally for one client.</summary>
    public async Task<PagedResult<ECatalogueDto>> SearchAllAsync(SearchAllECataloguesQuery query, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(query);
        if (query.ClientId is { } clientId)
        {
            await _lookup.EnsureClientAsync(clientId, cancellationToken).ConfigureAwait(false);
        }

        var page = await _catalogues.PageAsync(new SearchAllECataloguesSpec(query), query.PageNumber, query.PageSize, cancellationToken)
            .ConfigureAwait(false);
        var byId = new Dictionary<Guid, ECatalogueDto>();
        foreach (var group in page.Items.GroupBy(c => c.ClientId))
        {
            foreach (var dto in await ToDtosAsync(group.Key, group.ToList(), cancellationToken).ConfigureAwait(false))
            {
                byId[dto.Id] = dto;
            }
        }

        return new PagedResult<ECatalogueDto>(page.Items.Select(c => byId[c.Id]).ToList(), page.TotalCount, page.PageNumber, page.PageSize);
    }

    /// <summary>Brand Management → a brand's catalogs (Catalog ID, name, category, designs).</summary>
    public async Task<IReadOnlyList<ECatalogueDto>> ListForBrandAsync(Guid brandId, CancellationToken cancellationToken = default)
    {
        var brand = await _brands.GetByIdAsync(brandId, cancellationToken).ConfigureAwait(false)
            ?? throw new NotFoundException($"Brand {brandId} was not found.", CatalogueErrors.BrandNotFound);
        var catalogues = await _catalogues.ListAsync(new ECataloguesOfBrandSpec(brandId), cancellationToken).ConfigureAwait(false);
        return await ToDtosAsync(brand.ClientId, catalogues, cancellationToken).ConfigureAwait(false);
    }

    public async Task<ECatalogueDto> GetAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var catalogue = await _catalogues.GetByIdAsync(id, cancellationToken).ConfigureAwait(false)
            ?? throw new NotFoundException($"E-catalogue {id} was not found.", CatalogueErrors.ECatalogueNotFound);
        return (await ToDtosAsync(catalogue.ClientId, [catalogue], cancellationToken).ConfigureAwait(false))[0];
    }

    public async Task<ECatalogueDto> UploadAsync(Guid clientId, UploadECatalogueRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        await _lookup.EnsureClientAsync(clientId, cancellationToken).ConfigureAwait(false);
        await _lookup.EnsurePlacementAsync(clientId, request.CategoryId, request.BrandId, null, cancellationToken).ConfigureAwait(false);

        var owner = _currentUser.UserId ?? throw new InvalidOperationException("Uploads require a signed-in user.");
        var file = await _files.CommitUploadAsync(_options.ECataloguePurpose, request.UploadKey, owner, cancellationToken).ConfigureAwait(false);
        var code = await _codes.NextAsync(CatalogueCodeKinds.ECatalogue, cancellationToken).ConfigureAwait(false);
        var name = string.IsNullOrWhiteSpace(request.Name) ? file.FileName : request.Name;

        var catalogue = ECatalogue.Upload(code, clientId, request.CategoryId, request.BrandId, name, file.Key, file.SizeBytes);
        await _catalogues.AddAsync(catalogue, cancellationToken).ConfigureAwait(false);
        try
        {
            await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        }
        catch
        {
            await _files.DeleteAsync(file.Key, CancellationToken.None).ConfigureAwait(false);
            throw;
        }

        return await GetAsync(catalogue.Id, cancellationToken).ConfigureAwait(false);
    }

    private async Task<List<ECatalogueDto>> ToDtosAsync(Guid clientId, IReadOnlyList<ECatalogue> catalogues, CancellationToken cancellationToken)
    {
        var categories = await _lookup.CategoriesAsync(catalogues.Select(c => c.CategoryId), cancellationToken).ConfigureAwait(false);
        var brands = await _lookup.BrandsAsync(clientId, catalogues.Select(c => c.BrandId), cancellationToken).ConfigureAwait(false);
        var counts = await _lookup.ProductCountsAsync(catalogues.Select(c => c.Id).ToList(), cancellationToken).ConfigureAwait(false);

        var result = new List<ECatalogueDto>(catalogues.Count);
        foreach (var c in catalogues)
        {
            var fileName = c.Name.EndsWith(".pdf", StringComparison.OrdinalIgnoreCase) ? c.Name : c.Name + ".pdf";
            result.Add(new ECatalogueDto(
                c.Id, c.Code, c.ClientId, c.Name, categories.GetValueOrDefault(c.CategoryId), brands.GetValueOrDefault(c.BrandId),
                c.SizeBytes, counts.GetValueOrDefault(c.Id),
                await _files.GetDownloadUrlAsync(c.FileKey, fileName).ConfigureAwait(false), c.CreatedAtUtc));
        }

        return result;
    }
}
