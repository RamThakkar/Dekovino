using Dekovino.BuildingBlocks.Abstractions.Errors;
using Dekovino.BuildingBlocks.Abstractions.Paging;
using Dekovino.BuildingBlocks.Abstractions.Persistence;
using Dekovino.BuildingBlocks.Abstractions.Values;
using Dekovino.Catalogue.Contracts;
using Dekovino.Notifications.Contracts;
using Dekovino.Partners.Application.Accounts;
using Dekovino.Partners.Application.Common;
using Dekovino.Partners.Domain;
using Dekovino.Partners.Domain.Clients;
using Dekovino.Partners.Domain.Dealers;
using FluentValidation;
using FluentValidation.Results;
using Microsoft.Extensions.Options;

namespace Dekovino.Partners.Application.Dealers;

/// <summary>
/// Use cases behind "Dealer management": a client's dealers (list, detail,
/// onboard, edit, CSV import), brand assignment from the client's Catalogue
/// brands, service pincodes, and the shared access lifecycle.
/// </summary>
public sealed class DealerService : PartnerServiceBase<Dealer>
{
    private readonly IReadRepository<Client> _clients;
    private readonly IBrandDirectory _brands;
    private readonly PartnersOptions _options;

    public DealerService(
        IRepository<Dealer> dealers,
        IReadRepository<Client> clients,
        IBrandDirectory brands,
        PartnerServiceDependencies dependencies,
        IOptions<PartnersOptions> options)
        : base(dealers, dependencies)
    {
        ArgumentNullException.ThrowIfNull(options);
        _clients = clients;
        _brands = brands;
        _options = options.Value;
    }

    protected override string IdProofPurpose => _options.DealerIdProofPurpose;

    protected override string NotFoundCode => PartnerErrors.DealerNotFound;

    protected override string NoticeRelatedType => "dealer";

    protected override string PasswordChangedNoticeKind => _options.DealerPasswordChangedKind;

    protected override Guid ClientIdOf(Dealer partner) => partner.ClientId;

    protected override NoticeContact ContactOf(Dealer partner) => new(partner.Email, partner.Mobile, partner.UserId);

    public async Task<PagedResult<DealerSummaryDto>> SearchAsync(SearchDealersQuery query, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(query);
        await EnsureClientAsync(query.ClientId, cancellationToken).ConfigureAwait(false);

        var page = await Repository.PageAsync(new SearchDealersSpec(query, Today), query.PageNumber, query.PageSize, cancellationToken)
            .ConfigureAwait(false);
        var names = await BrandMapAsync(query.ClientId, page.Items.SelectMany(r => r.BrandIds), cancellationToken).ConfigureAwait(false);
        var reminded = await Deps.Notices.LastLoggedAsync(_options.DealerActivationReminderKind, page.Items.Select(r => r.Id).ToList(), cancellationToken)
            .ConfigureAwait(false);

        var items = page.Items.Select(r => new DealerSummaryDto(
            r.Id, r.Code, r.ClientId, r.Name, r.Mobile, r.Email, r.ReferenceCode,
            Brands(r.BrandIds, names), r.ServicePincodes.Order(StringComparer.Ordinal).ToList(),
            r.Status, r.OnboardedOn, r.AccessValidTill, r.IsAccessExpired, LastOrNull(reminded, r.Id))).ToList();

        return new PagedResult<DealerSummaryDto>(items, page.TotalCount, page.PageNumber, page.PageSize);
    }

    public async Task<DealerDetailDto> GetAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var dealer = await LoadAsync(id, cancellationToken).ConfigureAwait(false);
        var brandIds = dealer.Brands.Select(b => b.BrandId).ToList();
        var names = await BrandMapAsync(dealer.ClientId, brandIds, cancellationToken).ConfigureAwait(false);
        var reminded = await Deps.Notices.LastLoggedAsync(_options.DealerActivationReminderKind, [dealer.Id], cancellationToken).ConfigureAwait(false);

        return new DealerDetailDto(
            dealer.Id, dealer.Code, dealer.ClientId, dealer.Name, dealer.Mobile, dealer.Email, dealer.ReferenceCode,
            dealer.Address, dealer.Gst, Brands(brandIds, names),
            dealer.ServicePincodes.Select(p => p.Code).Order(StringComparer.Ordinal).ToList(),
            dealer.Status, dealer.OnboardedOn, dealer.AccessValidTill, dealer.IsAccessExpired(Today),
            dealer.UserId is not null, await IdProofUrlAsync(dealer).ConfigureAwait(false), dealer.CreatedAtUtc,
            LastOrNull(reminded, dealer.Id), dealer.Brands.Where(b => b.IsActive).Select(b => b.BrandId).ToList());
    }

    /// <summary>The dealer whose sign-in account is <paramref name="userId"/> (the dealer app's profile).</summary>
    public async Task<DealerDetailDto> GetForUserAsync(Guid userId, CancellationToken cancellationToken = default) =>
        await GetAsync(await DealerIdOfUserAsync(userId, cancellationToken).ConfigureAwait(false), cancellationToken).ConfigureAwait(false);

    /// <summary>
    /// "Activate your brands": the dealer turns an assigned brand on or off. Orders of inactive
    /// brands don't reach the dealer.
    /// </summary>
    public async Task<DealerDetailDto> SetBrandActiveAsync(Guid dealerId, Guid brandId, bool active, CancellationToken cancellationToken = default)
    {
        var dealer = await LoadAsync(dealerId, cancellationToken).ConfigureAwait(false);
        dealer.SetBrandActive(brandId, active, Deps.Clock.UtcNow);
        await Deps.UnitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        return await GetAsync(dealerId, cancellationToken).ConfigureAwait(false);
    }

    /// <summary>The dealer id of a signed-in dealer account; 403 for any other account.</summary>
    public async Task<Guid> DealerIdOfUserAsync(Guid userId, CancellationToken cancellationToken = default) =>
        await Repository.FirstOrDefaultAsync(new DealerOfUserSpec(userId), cancellationToken).ConfigureAwait(false) is { } dealer
            ? dealer.Id
            : throw new UnauthorizedAccessException("This is only available to dealer accounts.");

    /// <summary>
    /// "Remind to activate" from the client portal: logs a reminder for a dealer that is
    /// still waiting for activation (activation itself stays with Admin and the dealer).
    /// </summary>
    public async Task<LoggedNotice> RemindAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var dealer = await LoadAsync(id, cancellationToken).ConfigureAwait(false);
        if (dealer.Status != PartnerStatus.PendingActivation)
        {
            throw new ConflictException("Only dealers waiting for activation can be reminded.", PartnerErrors.NotPendingActivation);
        }

        return (await LogNoticeAsync(_options.DealerActivationReminderKind, dealer, cancellationToken).ConfigureAwait(false))!;
    }

    private static DateTimeOffset? LastOrNull(IReadOnlyDictionary<Guid, DateTimeOffset> last, Guid id) =>
        last.TryGetValue(id, out var at) ? at : null;

    public async Task<DealerDetailDto> OnboardAsync(Guid clientId, OnboardDealerRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        await EnsureClientAsync(clientId, cancellationToken).ConfigureAwait(false);
        await EnsureBrandsAsync(clientId, request.BrandIds, cancellationToken).ConfigureAwait(false);
        await EnsureLoginFreeAsync(request.Mobile, request.Email, null, null, cancellationToken).ConfigureAwait(false);

        var code = await Deps.Codes.NextAsync(PartnerCodeKinds.Dealer, cancellationToken).ConfigureAwait(false);
        var dealer = Dealer.Onboard(
            code, clientId,
            new DealerProfile(request.Name, request.Mobile, request.Email, request.ReferenceCode, request.Address, request.Gst),
            request.BrandIds, request.ServicePincodes, request.OnboardedOn, request.AccessValidTill);

        var fileKey = await CommitIdProofAsync(request.IdProofUploadKey, cancellationToken).ConfigureAwait(false);
        dealer.ReplaceIdProof(fileKey);

        var userId = await Deps.Accounts.CreateAsync(ToAccount(dealer), request.Password, cancellationToken).ConfigureAwait(false);
        dealer.LinkAccount(userId);

        await Repository.AddAsync(dealer, cancellationToken).ConfigureAwait(false);
        await SaveOrUndoAsync(userId, fileKey, cancellationToken).ConfigureAwait(false);

        return await GetAsync(dealer.Id, cancellationToken).ConfigureAwait(false);
    }

    public async Task<DealerDetailDto> UpdateAsync(Guid id, UpdateDealerRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var dealer = await LoadAsync(id, cancellationToken).ConfigureAwait(false);
        await EnsureBrandsAsync(dealer.ClientId, request.BrandIds, cancellationToken).ConfigureAwait(false);
        await EnsureLoginFreeAsync(request.Mobile, request.Email, dealer.Id, dealer.UserId, cancellationToken).ConfigureAwait(false);

        dealer.UpdateProfile(new DealerProfile(request.Name, request.Mobile, request.Email, request.ReferenceCode, request.Address, request.Gst));
        dealer.AssignBrands(request.BrandIds);
        dealer.SetServiceArea(request.ServicePincodes);
        dealer.ChangeAccessPeriod(request.OnboardedOn, request.AccessValidTill);

        var newFile = await CommitIdProofAsync(request.IdProofUploadKey, cancellationToken).ConfigureAwait(false);
        var previousFile = dealer.IdProofKey;
        if (newFile is not null || request.RemoveIdProof)
        {
            dealer.ReplaceIdProof(newFile);
        }

        await SaveOrUndoAsync(null, newFile, cancellationToken).ConfigureAwait(false);
        await DeleteReplacedFileAsync(previousFile, dealer.IdProofKey).ConfigureAwait(false);
        await SyncAccountAsync(dealer, cancellationToken).ConfigureAwait(false);

        return await GetAsync(dealer.Id, cancellationToken).ConfigureAwait(false);
    }

    /// <summary>Creates every row or none. Brands are matched by name among the client's brands.</summary>
    public async Task<ImportResult> ImportAsync(Guid clientId, ImportDealersRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        await EnsureClientAsync(clientId, cancellationToken).ConfigureAwait(false);

        var brandNames = request.Rows.SelectMany(r => r.Brands).Select(b => b.Trim()).Where(b => b.Length > 0)
            .Distinct(StringComparer.OrdinalIgnoreCase).ToList();
        var brands = (await _brands.FindByNamesAsync(clientId, brandNames, cancellationToken).ConfigureAwait(false))
            .ToDictionary(b => b.Name, b => b.Id, StringComparer.OrdinalIgnoreCase);

        var mobiles = request.Rows.Select(r => PhoneNumber.Normalize(r.Mobile)).ToList();
        var existing = (await Repository.ListAsync(new DealersByMobilesSpec(mobiles), cancellationToken).ConfigureAwait(false))
            .ToHashSet(StringComparer.Ordinal);

        var failures = new List<ValidationFailure>();
        for (var i = 0; i < request.Rows.Count; i++)
        {
            var unknown = request.Rows[i].Brands.Where(b => !brands.ContainsKey(b.Trim())).ToList();
            if (unknown.Count > 0)
            {
                failures.Add(new ValidationFailure($"Rows[{i}].Brands", $"Unknown brands for this client: {string.Join(", ", unknown)}."));
            }

            if (existing.Contains(mobiles[i])
                || await Deps.Accounts.IsMobileTakenAsync(mobiles[i], null, cancellationToken).ConfigureAwait(false))
            {
                failures.Add(new ValidationFailure($"Rows[{i}].Mobile", $"{request.Rows[i].Mobile} is already in use."));
            }

            if (request.Rows[i].Email is { Length: > 0 } email
                && await Deps.Accounts.IsEmailTakenAsync(email.Trim().ToLowerInvariant(), null, cancellationToken).ConfigureAwait(false))
            {
                failures.Add(new ValidationFailure($"Rows[{i}].Email", $"{email.Trim()} is already in use."));
            }
        }

        if (failures.Count > 0)
        {
            throw new ValidationException(failures);
        }

        var createdUsers = new List<Guid>();
        var codes = new List<string>();
        try
        {
            foreach (var row in request.Rows)
            {
                var code = await Deps.Codes.NextAsync(PartnerCodeKinds.Dealer, cancellationToken).ConfigureAwait(false);
                var dealer = Dealer.Onboard(
                    code, clientId,
                    new DealerProfile(row.Name, row.Mobile, row.Email, row.ReferenceCode, row.Address, row.Gst),
                    row.Brands.Select(b => brands[b.Trim()]), row.ServicePincodes, row.OnboardedOn ?? Today, row.AccessValidTill);

                var userId = await Deps.Accounts.CreateAsync(ToAccount(dealer), null, cancellationToken).ConfigureAwait(false);
                createdUsers.Add(userId);
                dealer.LinkAccount(userId);

                await Repository.AddAsync(dealer, cancellationToken).ConfigureAwait(false);
                codes.Add(code);
            }

            await Deps.UnitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        }
        catch
        {
            foreach (var userId in createdUsers)
            {
                await Deps.Accounts.DeleteAsync(userId, CancellationToken.None).ConfigureAwait(false);
            }

            throw;
        }

        return new ImportResult(codes.Count, codes);
    }

    protected override PartnerAccount ToAccount(Dealer partner) =>
        new(PartnerKind.Dealer, partner.ClientId, partner.Name, partner.Email, partner.Mobile, partner.AccessValidTill, partner.CanSignIn());

    private static List<BrandRef> Brands(IEnumerable<Guid> ids, Dictionary<Guid, BrandRef> map) =>
        ids.Where(map.ContainsKey).Select(id => map[id]).OrderBy(b => b.Name, StringComparer.OrdinalIgnoreCase).ToList();

    private async Task<Dictionary<Guid, BrandRef>> BrandMapAsync(Guid clientId, IEnumerable<Guid> ids, CancellationToken cancellationToken)
    {
        var distinct = ids.Distinct().ToList();
        if (distinct.Count == 0)
        {
            return [];
        }

        var found = await _brands.GetAsync(clientId, distinct, cancellationToken).ConfigureAwait(false);
        return found.ToDictionary(b => b.Id);
    }

    private async Task EnsureClientAsync(Guid clientId, CancellationToken cancellationToken)
    {
        if (!await _clients.ExistsAsync(clientId, cancellationToken).ConfigureAwait(false))
        {
            throw new NotFoundException($"Client {clientId} was not found.", PartnerErrors.ClientNotFound);
        }
    }

    private async Task EnsureBrandsAsync(Guid clientId, IReadOnlyList<Guid> brandIds, CancellationToken cancellationToken)
    {
        var wanted = brandIds.Distinct().ToList();
        var found = await _brands.GetAsync(clientId, wanted, cancellationToken).ConfigureAwait(false);
        if (found.Count != wanted.Count)
        {
            throw new ValidationException([new ValidationFailure("BrandIds", "One or more brands do not exist for this client.")
            {
                ErrorCode = PartnerErrors.UnknownBrand,
            }]);
        }
    }

    private async Task EnsureLoginFreeAsync(string mobile, string? email, Guid? dealerId, Guid? userId, CancellationToken cancellationToken)
    {
        var normalized = PhoneNumber.Normalize(mobile);
        if (await Repository.AnyAsync(new DealerByMobileSpec(normalized, dealerId), cancellationToken).ConfigureAwait(false)
            || await Deps.Accounts.IsMobileTakenAsync(normalized, userId, cancellationToken).ConfigureAwait(false))
        {
            throw new ConflictException($"{mobile.Trim()} is already in use.", PartnerErrors.MobileTaken);
        }

        if (!string.IsNullOrWhiteSpace(email)
            && await Deps.Accounts.IsEmailTakenAsync(email.Trim().ToLowerInvariant(), userId, cancellationToken).ConfigureAwait(false))
        {
            throw new ConflictException($"{email.Trim()} is already in use.", PartnerErrors.EmailTaken);
        }
    }
}
