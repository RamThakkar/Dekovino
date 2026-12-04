using Dekovino.BuildingBlocks.Abstractions.Errors;
using Dekovino.BuildingBlocks.Abstractions.Paging;
using Dekovino.BuildingBlocks.Abstractions.Persistence;
using Dekovino.Notifications.Contracts;
using Dekovino.Partners.Application.Accounts;
using Dekovino.Partners.Application.Common;
using Dekovino.Partners.Domain;
using Dekovino.Partners.Domain.Clients;
using Dekovino.Partners.Domain.Dealers;
using FluentValidation;
using FluentValidation.Results;
using Microsoft.Extensions.Options;

namespace Dekovino.Partners.Application.Clients;

/// <summary>
/// Use cases behind "Onboard clients" and "Manage clients": list, detail, onboard
/// (with sign-in and ID proof), edit, CSV import, renew/revoke/restore, set
/// password, remove (not while the client still has dealers).
/// </summary>
public sealed class ClientService : PartnerServiceBase<Client>
{
    private readonly IReadRepository<Dealer> _dealers;
    private readonly PartnersOptions _options;

    public ClientService(
        IRepository<Client> clients,
        IReadRepository<Dealer> dealers,
        PartnerServiceDependencies dependencies,
        IOptions<PartnersOptions> options)
        : base(clients, dependencies)
    {
        ArgumentNullException.ThrowIfNull(options);
        _dealers = dealers;
        _options = options.Value;
    }

    protected override string IdProofPurpose => _options.ClientIdProofPurpose;

    protected override string NotFoundCode => PartnerErrors.ClientNotFound;

    protected override string NoticeRelatedType => "client";

    protected override string PasswordChangedNoticeKind => _options.ClientPasswordChangedKind;

    protected override Guid ClientIdOf(Client partner) => partner.Id;

    protected override NoticeContact ContactOf(Client partner) =>
        new(partner.Email, partner.SalesMobile ?? partner.EnquiryMobile, partner.UserId);

    public Task<PagedResult<ClientSummaryDto>> SearchAsync(SearchClientsQuery query, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(query);
        return Repository.PageAsync(new SearchClientsSpec(query, Today), query.PageNumber, query.PageSize, cancellationToken);
    }

    public async Task<ClientDetailDto> GetAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var client = await LoadAsync(id, cancellationToken).ConfigureAwait(false);
        var dealerCount = await _dealers.CountAsync(new DealersOfClientSpec(id), cancellationToken).ConfigureAwait(false);
        return new ClientDetailDto(
            client.Id, client.Code, client.Name, client.Email, client.Gst, client.EnquiryMobile, client.SalesMobile,
            client.Status, client.OnboardedOn, client.AccessValidTill, client.IsAccessExpired(Today), dealerCount,
            client.UserId is not null, await IdProofUrlAsync(client).ConfigureAwait(false), client.CreatedAtUtc);
    }

    public async Task<ClientDetailDto> OnboardAsync(OnboardClientRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        await EnsureEmailFreeAsync(request.Email, null, null, cancellationToken).ConfigureAwait(false);

        var code = await Deps.Codes.NextAsync(PartnerCodeKinds.Client, cancellationToken).ConfigureAwait(false);
        var client = Client.Onboard(
            code,
            new ClientProfile(request.Name, request.Email, request.Gst, request.EnquiryMobile, request.SalesMobile),
            request.OnboardedOn,
            request.AccessValidTill);

        var fileKey = await CommitIdProofAsync(request.IdProofUploadKey, cancellationToken).ConfigureAwait(false);
        client.ReplaceIdProof(fileKey);

        var userId = await Deps.Accounts.CreateAsync(ToAccount(client), request.Password, cancellationToken).ConfigureAwait(false);
        client.LinkAccount(userId);

        await Repository.AddAsync(client, cancellationToken).ConfigureAwait(false);
        await SaveOrUndoAsync(userId, fileKey, cancellationToken).ConfigureAwait(false);
        await LogNoticeAsync(_options.ClientAccountCreatedKind, client, cancellationToken).ConfigureAwait(false);

        return await GetAsync(client.Id, cancellationToken).ConfigureAwait(false);
    }

    public async Task<ClientDetailDto> UpdateAsync(Guid id, UpdateClientRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var client = await LoadAsync(id, cancellationToken).ConfigureAwait(false);
        await EnsureEmailFreeAsync(request.Email, client.Id, client.UserId, cancellationToken).ConfigureAwait(false);

        client.UpdateProfile(new ClientProfile(request.Name, request.Email, request.Gst, request.EnquiryMobile, request.SalesMobile));
        client.ChangeAccessPeriod(request.OnboardedOn, request.AccessValidTill);

        var newFile = await CommitIdProofAsync(request.IdProofUploadKey, cancellationToken).ConfigureAwait(false);
        var previousFile = client.IdProofKey;
        if (newFile is not null || request.RemoveIdProof)
        {
            client.ReplaceIdProof(newFile);
        }

        await SaveOrUndoAsync(null, newFile, cancellationToken).ConfigureAwait(false);
        await DeleteReplacedFileAsync(previousFile, client.IdProofKey).ConfigureAwait(false);
        await SyncAccountAsync(client, cancellationToken).ConfigureAwait(false);

        return await GetAsync(client.Id, cancellationToken).ConfigureAwait(false);
    }

    /// <summary>Creates every row or none. Accounts are created without passwords (set one per client later).</summary>
    public async Task<ImportResult> ImportAsync(ImportClientsRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);

        var emails = request.Rows.Select(r => r.Email.Trim().ToLowerInvariant()).ToList();
        var existing = (await Repository.ListAsync(new ClientsByEmailsSpec(emails), cancellationToken).ConfigureAwait(false))
            .ToHashSet(StringComparer.OrdinalIgnoreCase);

        var failures = new List<ValidationFailure>();
        for (var i = 0; i < emails.Count; i++)
        {
            if (existing.Contains(emails[i])
                || await Deps.Accounts.IsEmailTakenAsync(emails[i], null, cancellationToken).ConfigureAwait(false))
            {
                failures.Add(new ValidationFailure($"Rows[{i}].Email", $"{emails[i]} is already in use."));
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
                var code = await Deps.Codes.NextAsync(PartnerCodeKinds.Client, cancellationToken).ConfigureAwait(false);
                var client = Client.Onboard(
                    code,
                    new ClientProfile(row.Name, row.Email, row.Gst, row.EnquiryMobile, row.SalesMobile),
                    row.OnboardedOn ?? Today,
                    row.AccessValidTill);

                var userId = await Deps.Accounts.CreateAsync(ToAccount(client), null, cancellationToken).ConfigureAwait(false);
                createdUsers.Add(userId);
                client.LinkAccount(userId);

                await Repository.AddAsync(client, cancellationToken).ConfigureAwait(false);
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

    public override async Task RemoveAsync(Guid id, CancellationToken cancellationToken = default)
    {
        if (await _dealers.AnyAsync(new DealersOfClientSpec(id), cancellationToken).ConfigureAwait(false))
        {
            throw new ConflictException(
                "Remove or reassign this client's dealers before removing the client.", PartnerErrors.ClientHasDealers);
        }

        await base.RemoveAsync(id, cancellationToken).ConfigureAwait(false);
    }

    protected override PartnerAccount ToAccount(Client partner) =>
        new(PartnerKind.Client, partner.Id, partner.Name, partner.Email, null, partner.AccessValidTill, partner.CanSignIn());

    private async Task EnsureEmailFreeAsync(string email, Guid? clientId, Guid? userId, CancellationToken cancellationToken)
    {
        if (await Repository.AnyAsync(new ClientByEmailSpec(email, clientId), cancellationToken).ConfigureAwait(false)
            || await Deps.Accounts.IsEmailTakenAsync(email.Trim().ToLowerInvariant(), userId, cancellationToken).ConfigureAwait(false))
        {
            throw new ConflictException($"{email.Trim()} is already in use.", PartnerErrors.EmailTaken);
        }
    }
}
