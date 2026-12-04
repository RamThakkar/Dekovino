using Dekovino.BuildingBlocks.Abstractions.Errors;
using Dekovino.BuildingBlocks.Abstractions.Persistence;
using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Abstractions.Storage;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.Notifications.Contracts;
using Dekovino.Partners.Application.Accounts;
using Dekovino.Partners.Domain;

namespace Dekovino.Partners.Application.Common;

/// <summary>Services every partner use case needs, injected once.</summary>
public sealed record PartnerServiceDependencies(
    IPartnersUnitOfWork UnitOfWork,
    IPartnerAccounts Accounts,
    IFileStorageService Files,
    ICodeGenerator Codes,
    IBusinessCalendar Calendar,
    ICurrentUser CurrentUser,
    INotificationLog Notices,
    IClock Clock);

/// <summary>
/// The access lifecycle shared by clients and dealers: renew, revoke, restore,
/// set password, remove, ID proof files and keeping the sign-in account in step
/// with the record. Client and dealer services add their own create/edit/list.
/// <para>
/// The record and its account live in different stores (module schema, Identity),
/// so the record is saved first and the account updated after; on create, a
/// failed save deletes the new account and file again.
/// </para>
/// </summary>
public abstract class PartnerServiceBase<TPartner>
    where TPartner : Partner
{
    protected PartnerServiceBase(IRepository<TPartner> repository, PartnerServiceDependencies dependencies)
    {
        ArgumentNullException.ThrowIfNull(dependencies);
        Repository = repository;
        Deps = dependencies;
    }

    protected IRepository<TPartner> Repository { get; }

    protected PartnerServiceDependencies Deps { get; }

    protected DateOnly Today => Deps.Calendar.Today;

    /// <summary>Upload purpose of this partner's ID proof.</summary>
    protected abstract string IdProofPurpose { get; }

    protected abstract string NotFoundCode { get; }

    protected abstract PartnerAccount ToAccount(TPartner partner);

    /// <summary>Related type of this partner in notices (<c>client</c> or <c>dealer</c>).</summary>
    protected abstract string NoticeRelatedType { get; }

    /// <summary>Notice kind logged when Admin sets this partner's password.</summary>
    protected abstract string PasswordChangedNoticeKind { get; }

    /// <summary>The client a notice about <paramref name="partner"/> concerns: the client itself, or a dealer's client.</summary>
    protected abstract Guid ClientIdOf(TPartner partner);

    /// <summary>Where messages to <paramref name="partner"/> go (email, mobile for SMS and WhatsApp, its account for push).</summary>
    protected abstract NoticeContact ContactOf(TPartner partner);

    public Task RenewAsync(Guid id, RenewAccessRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        return ChangeAccessAsync(id, p => p.Renew(request.AccessValidTill, Today), cancellationToken);
    }

    public Task RevokeAsync(Guid id, CancellationToken cancellationToken = default) =>
        ChangeAccessAsync(id, p => p.Revoke(), cancellationToken);

    public Task RestoreAsync(Guid id, CancellationToken cancellationToken = default) =>
        ChangeAccessAsync(id, p => p.Restore(), cancellationToken);

    public async Task SetPasswordAsync(Guid id, SetPasswordRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var partner = await LoadAsync(id, cancellationToken).ConfigureAwait(false);

        if (partner.UserId is { } userId)
        {
            await Deps.Accounts.SetPasswordAsync(userId, request.Password, cancellationToken).ConfigureAwait(false);
        }
        else
        {
            // Records imported before accounts existed get one now.
            var created = await Deps.Accounts.CreateAsync(ToAccount(partner), request.Password, cancellationToken).ConfigureAwait(false);
            partner.LinkAccount(created);
            await SaveOrUndoAsync(created, null, cancellationToken).ConfigureAwait(false);
        }

        // "Password changed by others" for the partner's portal.
        await LogNoticeAsync(PasswordChangedNoticeKind, partner, cancellationToken).ConfigureAwait(false);
    }

    /// <summary>Soft-deletes the record and disables its account. Subclasses add their own preconditions.</summary>
    public virtual async Task RemoveAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var partner = await LoadAsync(id, cancellationToken).ConfigureAwait(false);
        Repository.Remove(partner);
        await Deps.UnitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);

        if (partner.UserId is { } userId)
        {
            await Deps.Accounts.UpdateAsync(userId, ToAccount(partner) with { IsActive = false }, cancellationToken).ConfigureAwait(false);
        }
    }

    /// <summary>Logs a notice of <paramref name="kind"/> about <paramref name="partner"/> (an empty kind turns it off).</summary>
    protected async Task<LoggedNotice?> LogNoticeAsync(string kind, TPartner partner, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(partner);
        return string.IsNullOrWhiteSpace(kind)
            ? null
            : await Deps.Notices.LogAsync(
                new NoticeEntry(kind, $"{partner.Code} {partner.Name}", partner.Name, NoticeRelatedType, partner.Id, ClientIdOf(partner),
                    Contact: ContactOf(partner)),
                cancellationToken).ConfigureAwait(false);
    }

    protected async Task<TPartner> LoadAsync(Guid id, CancellationToken cancellationToken) =>
        await Repository.GetByIdAsync(id, cancellationToken).ConfigureAwait(false)
        ?? throw new NotFoundException($"{typeof(TPartner).Name} {id} was not found.", NotFoundCode);

    /// <summary>Verifies and stores an uploaded ID proof; returns its key (null when none was sent).</summary>
    protected async Task<string?> CommitIdProofAsync(string? uploadKey, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(uploadKey))
        {
            return null;
        }

        var owner = Deps.CurrentUser.UserId ?? throw new InvalidOperationException("Uploads require a signed-in user.");
        var stored = await Deps.Files.CommitUploadAsync(IdProofPurpose, uploadKey, owner, cancellationToken).ConfigureAwait(false);
        return stored.Key;
    }

    /// <summary>Presigned link to the ID proof (private file), or null.</summary>
    protected async Task<Uri?> IdProofUrlAsync(TPartner partner) =>
        (partner ?? throw new ArgumentNullException(nameof(partner))).IdProofKey is { } key ? await Deps.Files.GetDownloadUrlAsync(key).ConfigureAwait(false) : null;

    /// <summary>
    /// A CSV import in one save: for each row, a code, the partner and its sign-in account. If
    /// anything fails, the accounts created so far are deleted and nothing is saved.
    /// </summary>
    protected async Task<ImportResult> ImportRowsAsync<TRow>(
        IEnumerable<TRow> rows, string codeKind, Func<TRow, string, TPartner> onboard, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(rows);
        ArgumentNullException.ThrowIfNull(onboard);
        var createdUsers = new List<Guid>();
        var codes = new List<string>();
        try
        {
            foreach (var row in rows)
            {
                var code = await Deps.Codes.NextAsync(codeKind, cancellationToken).ConfigureAwait(false);
                var partner = onboard(row, code);
                var userId = await Deps.Accounts.CreateAsync(ToAccount(partner), null, cancellationToken).ConfigureAwait(false);
                createdUsers.Add(userId);
                partner.LinkAccount(userId);
                await Repository.AddAsync(partner, cancellationToken).ConfigureAwait(false);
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

    /// <summary>Saves; if that fails, deletes the account and file created for this change, then rethrows.</summary>
    protected async Task SaveOrUndoAsync(Guid? createdUserId, string? createdFileKey, CancellationToken cancellationToken)
    {
        try
        {
            await Deps.UnitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        }
        catch
        {
            if (createdUserId is { } userId)
            {
                await Deps.Accounts.DeleteAsync(userId, CancellationToken.None).ConfigureAwait(false);
            }

            if (createdFileKey is not null)
            {
                await Deps.Files.DeleteAsync(createdFileKey, CancellationToken.None).ConfigureAwait(false);
            }

            throw;
        }
    }

    /// <summary>Applies an ID proof change after the record saved: deletes the replaced file.</summary>
    protected async Task DeleteReplacedFileAsync(string? previousKey, string? currentKey)
    {
        if (previousKey is not null && previousKey != currentKey)
        {
            await Deps.Files.DeleteAsync(previousKey, CancellationToken.None).ConfigureAwait(false);
        }
    }

    /// <summary>Pushes the record's current state (name, login, end date, status) to its account.</summary>
    protected async Task SyncAccountAsync(TPartner partner, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(partner);
        if (partner.UserId is { } userId)
        {
            await Deps.Accounts.UpdateAsync(userId, ToAccount(partner), cancellationToken).ConfigureAwait(false);
        }
    }

    private async Task ChangeAccessAsync(Guid id, Action<TPartner> change, CancellationToken cancellationToken)
    {
        var partner = await LoadAsync(id, cancellationToken).ConfigureAwait(false);
        change(partner); // tracked entity: no Update() call, change tracking saves it
        await Deps.UnitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        await SyncAccountAsync(partner, cancellationToken).ConfigureAwait(false);
    }
}
