using Dekovino.BuildingBlocks.Abstractions.Errors;
using Dekovino.BuildingBlocks.Abstractions.Paging;
using Dekovino.BuildingBlocks.Abstractions.Persistence;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.BuildingBlocks.Abstractions.Values;
using Dekovino.Catalogue.Contracts;
using Dekovino.Marketing.Domain;
using Dekovino.Marketing.Domain.Promotions;
using Dekovino.Partners.Contracts;
using FluentValidation;
using FluentValidation.Results;

namespace Dekovino.Marketing.Application.Promotions;

/// <summary>
/// "Promo codes" and "Discounted range": list (by client, Active/Expired, search),
/// detail, create, edit, remove. Eligibility is checked against the Catalogue
/// module (<see cref="ICataloguePlacements"/>), the client against Partners.
/// </summary>
public sealed class PromotionService
{
    private readonly IRepository<Promotion> _promotions;
    private readonly IMarketingUnitOfWork _unitOfWork;
    private readonly ICataloguePlacements _catalogue;
    private readonly IClientDirectory _clients;
    private readonly ICodeGenerator _codes;
    private readonly IBusinessCalendar _calendar;

    public PromotionService(
        IRepository<Promotion> promotions,
        IMarketingUnitOfWork unitOfWork,
        ICataloguePlacements catalogue,
        IClientDirectory clients,
        ICodeGenerator codes,
        IBusinessCalendar calendar)
    {
        _promotions = promotions;
        _unitOfWork = unitOfWork;
        _catalogue = catalogue;
        _clients = clients;
        _codes = codes;
        _calendar = calendar;
    }

    public async Task<PagedResult<PromotionDto>> SearchAsync(SearchPromotionsQuery query, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(query);
        var page = await _promotions.PageAsync(new SearchPromotionsSpec(query, _calendar.Today), query.PageNumber, query.PageSize, cancellationToken)
            .ConfigureAwait(false);
        var items = await ToDtosAsync(page.Items, cancellationToken).ConfigureAwait(false);
        return new PagedResult<PromotionDto>(items, page.TotalCount, page.PageNumber, page.PageSize);
    }

    public async Task<PromotionDto> GetAsync(PromotionKind kind, Guid id, CancellationToken cancellationToken = default) =>
        (await ToDtosAsync([await LoadAsync(kind, id, cancellationToken).ConfigureAwait(false)], cancellationToken).ConfigureAwait(false))[0];

    public async Task<PromotionDto> CreateAsync(PromotionKind kind, SavePromotionRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        await CheckAsync(kind, request, null, cancellationToken).ConfigureAwait(false);

        var code = await _codes.NextAsync(kind == PromotionKind.PromoCode ? MarketingCodeKinds.PromoCode : MarketingCodeKinds.DiscountedRange, cancellationToken)
            .ConfigureAwait(false);
        var promotion = Promotion.Create(kind, code, request.ClientId, Details(request), _calendar.Today);

        await _promotions.AddAsync(promotion, cancellationToken).ConfigureAwait(false);
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        return await GetAsync(kind, promotion.Id, cancellationToken).ConfigureAwait(false);
    }

    /// <summary>Edits a promotion. The client can't change (create a new one instead).</summary>
    public async Task<PromotionDto> UpdateAsync(PromotionKind kind, Guid id, SavePromotionRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var promotion = await LoadAsync(kind, id, cancellationToken).ConfigureAwait(false);
        if (request.ClientId != promotion.ClientId)
        {
            throw new ValidationException([new ValidationFailure("ClientId", "A promotion can't move to another client.")]);
        }

        await CheckAsync(kind, request, id, cancellationToken).ConfigureAwait(false);
        promotion.Update(Details(request), _calendar.Today);
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        return await GetAsync(kind, id, cancellationToken).ConfigureAwait(false);
    }

    public async Task RemoveAsync(PromotionKind kind, Guid id, CancellationToken cancellationToken = default)
    {
        _promotions.Remove(await LoadAsync(kind, id, cancellationToken).ConfigureAwait(false));
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
    }

    private static PromotionDetails Details(SavePromotionRequest r) => new(
        r.Name,
        Discount.Create(r.DiscountType, r.DiscountValue),
        r.ValidTill,
        r.Condition,
        new PromotionEligibility(r.CategoryId, r.BrandId, r.ProductId, r.CatalogueId));

    private async Task CheckAsync(PromotionKind kind, SavePromotionRequest request, Guid? exceptId, CancellationToken cancellationToken)
    {
        if (await _clients.FindAsync(request.ClientId, cancellationToken).ConfigureAwait(false) is null)
        {
            throw new NotFoundException($"Client {request.ClientId} was not found.", MarketingErrors.ClientNotFound);
        }

        var failures = (await _catalogue.CheckAsync(
                new CataloguePlacement(request.ClientId, request.CategoryId, request.BrandId, request.ProductId, request.CatalogueId),
                cancellationToken).ConfigureAwait(false))
            .Select(p => new ValidationFailure(p.Field, p.Message) { ErrorCode = p.ErrorCode })
            .ToList();

        if (kind == PromotionKind.DiscountedRange && request.CatalogueId is null)
        {
            failures.Add(new ValidationFailure("CatalogueId", "Choose the e-catalogue of the range.") { ErrorCode = MarketingErrors.CatalogueRequired });
        }

        if (failures.Count > 0)
        {
            throw new ValidationException(failures);
        }

        if (await _promotions.AnyAsync(new PromotionNameTakenSpec(kind, request.ClientId, request.Name, exceptId), cancellationToken).ConfigureAwait(false))
        {
            throw new ConflictException($"This client already has a promotion named '{request.Name.Trim()}'.", MarketingErrors.NameTaken);
        }
    }

    private async Task<List<PromotionDto>> ToDtosAsync(IReadOnlyList<Promotion> promotions, CancellationToken cancellationToken)
    {
        var clients = (await _clients.FindManyAsync(promotions.Select(p => p.ClientId).Distinct().ToList(), cancellationToken).ConfigureAwait(false))
            .ToDictionary(c => c.Id, c => c.Name);
        var ids = promotions
            .SelectMany(p => new Guid?[] { p.CategoryId, p.BrandId, p.ProductId, p.CatalogueId })
            .OfType<Guid>()
            .Distinct()
            .ToList();
        var names = await _catalogue.NamesAsync(ids, cancellationToken).ConfigureAwait(false);
        var today = _calendar.Today;

        NamedRef Ref(Guid id, IReadOnlyDictionary<Guid, string> map) => new(id, map.TryGetValue(id, out var n) ? n : null);

        return promotions.Select(p => new PromotionDto(
            p.Id, p.Code, p.Kind, p.Name, p.Discount.Type, p.Discount.Value, p.ValidTill, p.Condition, p.State(today),
            Ref(p.ClientId, clients), Ref(p.CategoryId, names), Ref(p.BrandId, names), Ref(p.ProductId, names),
            p.CatalogueId is { } c ? Ref(c, names) : null,
            p.ModifiedAtUtc ?? p.CreatedAtUtc)).ToList();
    }

    private async Task<Promotion> LoadAsync(PromotionKind kind, Guid id, CancellationToken cancellationToken)
    {
        var promotion = await _promotions.GetByIdAsync(id, cancellationToken).ConfigureAwait(false);
        return promotion is not null && promotion.Kind == kind
            ? promotion
            : throw new NotFoundException($"Promotion {id} was not found.", MarketingErrors.NotFound);
    }
}
