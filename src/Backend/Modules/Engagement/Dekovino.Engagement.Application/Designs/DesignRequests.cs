using Dekovino.Access.Contracts;
using Dekovino.BuildingBlocks.Abstractions.Errors;
using Dekovino.BuildingBlocks.Abstractions.Paging;
using Dekovino.BuildingBlocks.Abstractions.Persistence;
using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Abstractions.Specifications;
using Dekovino.BuildingBlocks.Abstractions.Storage;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.BuildingBlocks.Abstractions.Values;
using Dekovino.Billing.Contracts;
using Dekovino.Catalogue.Contracts;
using Dekovino.Customers.Contracts;
using Dekovino.Engagement.Domain;
using Dekovino.Engagement.Domain.Designs;
using Dekovino.Notifications.Contracts;
using FluentValidation;
using Microsoft.Extensions.Options;

namespace Dekovino.Engagement.Application.Designs;

public sealed record DesignerDto(Guid Id, string? Name, string? EmployeeId);

/// <summary>
/// A row of "Custom designs" and of the designer's request board. <see cref="IsReadyToReturn"/>:
/// in progress with the final image attached ("Ready to return"). A customer's images are
/// private: <see cref="ReferenceImageUrl"/> and <see cref="ResultImageUrl"/> are null for anyone
/// but that customer and the assigned designer (the customer sees the result once returned);
/// <see cref="HasReferenceImage"/> and <see cref="HasResultImage"/> still tell staff they exist.
/// <see cref="Hotspots"/> (the areas marked on the room photo) and <see cref="Looks"/> (the
/// customer's saved versions) follow the final image's rule: the designer, and the customer
/// once the design is returned.
/// </summary>
public sealed record DesignRequestDto(
    Guid Id,
    string Code,
    string Title,
    string? Brief,
    string CustomerName,
    string? CustomerMobile,
    Guid? PackageId,
    DesignerDto? Designer,
    DesignRequestStatus Status,
    Uri? ReferenceImageUrl,
    DateTimeOffset RaisedAtUtc,
    DateTimeOffset StatusChangedAtUtc,
    Uri? ResultImageUrl,
    bool IsReadyToReturn,
    DateTimeOffset? StartedAtUtc,
    DateTimeOffset? DeliveredAtUtc,
    bool HasReferenceImage,
    bool HasResultImage,
    IReadOnlyList<Hotspot> Hotspots,
    IReadOnlyList<DesignLook> Looks);

/// <summary>The designer's hotspots on the room photo (replaces them; an empty list removes them).</summary>
public sealed record SaveHotspotsRequest(IReadOnlyList<Hotspot> Hotspots);

/// <summary>The customer's saved versions of a returned room (replaces them).</summary>
public sealed record SaveLooksRequest(IReadOnlyList<DesignLook> Looks);

public sealed class SaveHotspotsRequestValidator : AbstractValidator<SaveHotspotsRequest>
{
    public SaveHotspotsRequestValidator() => RuleFor(x => x.Hotspots).NotNull();
}

public sealed class SaveLooksRequestValidator : AbstractValidator<SaveLooksRequest>
{
    public SaveLooksRequestValidator() => RuleFor(x => x.Looks).NotNull();
}

/// <summary>Filters of "Custom designs" and the request board; newest raised first unless <see cref="OldestFirst"/>.</summary>
public sealed record SearchDesignRequestsQuery(
    DesignRequestStatus? Status, Guid? DesignerId, bool? Unassigned, string? Search, int PageNumber, int PageSize,
    bool? OpenOnly = null, bool OldestFirst = false);

/// <summary>The final image, uploaded with purpose <c>design-result</c> through <c>POST /api/files/uploads</c>.</summary>
public sealed record AttachDesignResultRequest(string UploadKey);

/// <summary>Records a design request. The image key is from <c>POST /api/files/uploads</c>. <see cref="CustomerUserId"/> is set only by the customer app.</summary>
public sealed record RaiseDesignRequest(
    string Title, string? Brief, string CustomerName, string? CustomerMobile, Guid? PackageId, string? ReferenceImageUploadKey,
    Guid? CustomerUserId = null);

/// <summary>
/// "Raise custom design" in the customer app, after buying the package
/// (<c>POST /api/customer/packages/{id}/purchase</c>): the purchase is used up by this request.
/// The room photo is uploaded with purpose <c>design-reference</c>.
/// </summary>
public sealed record CustomerDesignRequest(Guid PackageId, string Title, string? Brief, string? ReferenceImageUploadKey);

public sealed class CustomerDesignRequestValidator : AbstractValidator<CustomerDesignRequest>
{
    public CustomerDesignRequestValidator()
    {
        RuleFor(x => x.PackageId).NotEmpty();
        RuleFor(x => x.Title).NotEmpty().MaximumLength(DesignRequest.TitleMaxLength);
        RuleFor(x => x.Brief).MaximumLength(DesignRequest.BriefMaxLength);
        RuleFor(x => x.ReferenceImageUploadKey).MaximumLength(DesignRequest.FileKeyMaxLength);
    }
}

internal sealed class CustomerDesignRequestsSpec : Specification<DesignRequest>
{
    public CustomerDesignRequestsSpec(Guid customerUserId, Guid? id = null)
    {
        AddCriteria(d => d.CustomerUserId == customerUserId);
        if (id is { } requestId)
        {
            AddCriteria(d => d.Id == requestId);
        }

        AddOrderByDescending(d => d.RaisedAtUtc);
        AddOrderBy(d => d.Id);
        ApplyNoTracking();
    }
}

public sealed record AssignDesignerRequest(Guid DesignerId);

public sealed record ChangeDesignStatusRequest(DesignRequestStatus Status);

public sealed class RaiseDesignRequestValidator : AbstractValidator<RaiseDesignRequest>
{
    public RaiseDesignRequestValidator()
    {
        RuleFor(x => x.Title).NotEmpty().MaximumLength(DesignRequest.TitleMaxLength);
        RuleFor(x => x.Brief).MaximumLength(DesignRequest.BriefMaxLength);
        RuleFor(x => x.CustomerName).NotEmpty().MaximumLength(DesignRequest.NameMaxLength);
        RuleFor(x => x.CustomerMobile).Must(PhoneNumber.IsValid).When(x => !string.IsNullOrWhiteSpace(x.CustomerMobile))
            .WithMessage("Enter a phone number with 10 digits.");
        RuleFor(x => x.ReferenceImageUploadKey).MaximumLength(DesignRequest.FileKeyMaxLength);
        RuleFor(x => x.CustomerUserId).Null().WithMessage("Only the customer app links a request to a customer account.");
    }
}

public sealed class AssignDesignerRequestValidator : AbstractValidator<AssignDesignerRequest>
{
    public AssignDesignerRequestValidator() => RuleFor(x => x.DesignerId).NotEmpty();
}

public sealed class AttachDesignResultRequestValidator : AbstractValidator<AttachDesignResultRequest>
{
    public AttachDesignResultRequestValidator() => RuleFor(x => x.UploadKey).NotEmpty().MaximumLength(DesignRequest.FileKeyMaxLength);
}

public sealed class ChangeDesignStatusRequestValidator : AbstractValidator<ChangeDesignStatusRequest>
{
    public ChangeDesignStatusRequestValidator() => RuleFor(x => x.Status).IsInEnum();
}

internal sealed class SearchDesignRequestsSpec : Specification<DesignRequest>
{
    public SearchDesignRequestsSpec(SearchDesignRequestsQuery query)
    {
        if (query.Status is { } status)
        {
            AddCriteria(d => d.Status == status);
        }

        if (query.DesignerId is { } designerId)
        {
            AddCriteria(d => d.DesignerId == designerId);
        }

        if (query.Unassigned is true)
        {
            AddCriteria(d => d.DesignerId == null);
        }

        if (query.OpenOnly is true)
        {
            AddCriteria(d => d.Status != DesignRequestStatus.Delivered && d.Status != DesignRequestStatus.Cancelled);
        }

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = query.Search.Trim();
            AddCriteria(d => d.Code.Contains(term) || d.Title.Contains(term) || d.CustomerName.Contains(term));
        }

        if (query.OldestFirst)
        {
            AddOrderBy(d => d.RaisedAtUtc);
        }
        else
        {
            AddOrderByDescending(d => d.RaisedAtUtc);
        }

        AddOrderBy(d => d.Id);
        ApplyNoTracking();
        ApplyPaging(query.PageNumber, query.PageSize);
    }
}

/// <summary>Open requests, oldest first (Overview's "needs attention").</summary>
internal sealed class OpenDesignRequestsSpec : Specification<DesignRequest>
{
    public OpenDesignRequestsSpec(int take = 0)
    {
        AddCriteria(d => d.Status != DesignRequestStatus.Delivered && d.Status != DesignRequestStatus.Cancelled);
        AddOrderBy(d => d.StatusChangedAtUtc);
        AddOrderBy(d => d.Id);
        ApplyNoTracking();
        if (take > 0)
        {
            ApplyPaging(1, take);
        }
    }
}

/// <summary>Open requests of one designer (the work desk's counts and queue).</summary>
internal sealed class DesignerRequestsSpec : Specification<DesignRequest>
{
    public DesignerRequestsSpec(Guid designerId, bool readyOnly = false, int take = 0)
    {
        AddCriteria(d => d.DesignerId == designerId && d.Status != DesignRequestStatus.Delivered && d.Status != DesignRequestStatus.Cancelled);
        if (readyOnly)
        {
            AddCriteria(d => d.Status == DesignRequestStatus.InProgress && (d.ResultImageKey != null || d.HotspotsJson != null));
        }

        AddOrderBy(d => d.RaisedAtUtc);
        AddOrderBy(d => d.Id);
        ApplyNoTracking();
        if (take > 0)
        {
            ApplyPaging(1, take);
        }
    }
}

/// <summary>
/// "Custom designs" (Admin: requests, designer, status, reminders) and the designer's
/// request board (own requests: start, attach the final image, return, nudge the
/// customer). Notices go through <see cref="INotificationLog"/> and are sent in the background.
/// </summary>
public sealed class DesignRequestService
{
    private readonly IRepository<DesignRequest> _requests;
    private readonly IEngagementUnitOfWork _unitOfWork;
    private readonly IDesignerDirectory _designers;
    private readonly IFileStorageService _files;
    private readonly ICodeGenerator _codes;
    private readonly IClock _clock;
    private readonly ICurrentUser _currentUser;
    private readonly INotificationLog _notices;
    private readonly ICustomerDirectory _customers;
    private readonly IPackageEntitlements _packages;
    private readonly IStoreCatalogue _store;
    private readonly EngagementOptions _options;

    public DesignRequestService(
        IRepository<DesignRequest> requests,
        IEngagementUnitOfWork unitOfWork,
        IDesignerDirectory designers,
        IFileStorageService files,
        ICodeGenerator codes,
        IClock clock,
        ICurrentUser currentUser,
        INotificationLog notices,
        ICustomerDirectory customers,
        IPackageEntitlements packages,
        IStoreCatalogue store,
        IOptions<EngagementOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        _store = store;
        _customers = customers;
        _packages = packages;
        _requests = requests;
        _unitOfWork = unitOfWork;
        _designers = designers;
        _files = files;
        _codes = codes;
        _clock = clock;
        _currentUser = currentUser;
        _notices = notices;
        _options = options.Value;
    }

    public async Task<PagedResult<DesignRequestDto>> SearchAsync(SearchDesignRequestsQuery query, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(query);
        var page = await _requests.PageAsync(new SearchDesignRequestsSpec(query), query.PageNumber, query.PageSize, cancellationToken).ConfigureAwait(false);
        return new PagedResult<DesignRequestDto>(await ToDtosAsync(page.Items, cancellationToken).ConfigureAwait(false), page.TotalCount, page.PageNumber, page.PageSize);
    }

    public async Task<DesignRequestDto> GetAsync(Guid id, CancellationToken cancellationToken = default) =>
        (await ToDtosAsync([await LoadAsync(id, cancellationToken).ConfigureAwait(false)], cancellationToken).ConfigureAwait(false))[0];

    /// <summary>"Raise custom design": the customer's request, using up one purchase of the package.</summary>
    public async Task<DesignRequestDto> RaiseForCustomerAsync(Guid customerUserId, CustomerDesignRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var customer = await _customers.FindAsync(customerUserId, cancellationToken).ConfigureAwait(false)
            ?? throw new UnauthorizedAccessException("This is only available to customer accounts.");
        if (customer.Name is null)
        {
            throw new DomainException("Complete your profile (name) before raising a request.", EngagementErrors.ProfileIncomplete);
        }

        return await RaiseAsync(
            new RaiseDesignRequest(request.Title, request.Brief, customer.Name, customer.Mobile, request.PackageId, request.ReferenceImageUploadKey, customerUserId),
            cancellationToken).ConfigureAwait(false);
    }

    /// <summary>The customer's own design requests, newest first.</summary>
    public async Task<IReadOnlyList<DesignRequestDto>> ListForCustomerAsync(Guid customerUserId, CancellationToken cancellationToken = default) =>
        await ToDtosAsync(await _requests.ListAsync(new CustomerDesignRequestsSpec(customerUserId), cancellationToken).ConfigureAwait(false), cancellationToken)
            .ConfigureAwait(false);

    public async Task<DesignRequestDto> GetForCustomerAsync(Guid customerUserId, Guid id, CancellationToken cancellationToken = default) =>
        (await ToDtosAsync(await _requests.ListAsync(new CustomerDesignRequestsSpec(customerUserId, id), cancellationToken).ConfigureAwait(false), cancellationToken)
            .ConfigureAwait(false)).FirstOrDefault()
        ?? throw new NotFoundException($"Design request {id} was not found.", EngagementErrors.DesignNotFound);

    public async Task<DesignRequestDto> RaiseAsync(RaiseDesignRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        string? image = null;
        if (!string.IsNullOrWhiteSpace(request.ReferenceImageUploadKey))
        {
            var owner = _currentUser.UserId ?? throw new InvalidOperationException("Uploads require a signed-in user.");
            image = (await _files.CommitUploadAsync(_options.DesignReferencePurpose, request.ReferenceImageUploadKey, owner, cancellationToken)
                .ConfigureAwait(false)).Key;
        }

        var code = await _codes.NextAsync(EngagementCodeKinds.DesignRequest, cancellationToken).ConfigureAwait(false);
        var design = DesignRequest.Raise(
            code, request.Title, request.Brief, request.CustomerName,
            string.IsNullOrWhiteSpace(request.CustomerMobile) ? null : PhoneNumber.Normalize(request.CustomerMobile),
            request.PackageId, image, _clock.UtcNow, request.CustomerUserId);

        // A customer's request is paid for: it uses up one purchase of its package.
        Guid? purchase = null;
        if (request.CustomerUserId is { } customerUserId)
        {
            purchase = request.PackageId is { } packageId
                ? await _packages.UseAsync(customerUserId, packageId, _options.PackageUsedFor, design.Id, cancellationToken).ConfigureAwait(false)
                : null;
            if (purchase is null)
            {
                if (image is not null)
                {
                    await _files.DeleteAsync(image, CancellationToken.None).ConfigureAwait(false);
                }

                throw new ConflictException("Buy the package first (or it was already used or has expired).", EngagementErrors.PackageRequired);
            }
        }

        await _requests.AddAsync(design, cancellationToken).ConfigureAwait(false);
        try
        {
            await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        }
        catch when (image is not null || purchase is not null)
        {
            if (image is not null)
            {
                await _files.DeleteAsync(image, CancellationToken.None).ConfigureAwait(false);
            }

            if (purchase is { } used)
            {
                await _packages.ReleaseAsync(used, CancellationToken.None).ConfigureAwait(false);
            }

            throw;
        }

        // "New design request" to the admin, who assigns it to a designer.
        await _notices.LogAsync(
            new NoticeEntry(_options.DesignRequestedKind, $"{design.Code} {design.Title}", design.CustomerName, DesignRelatedType, design.Id, null,
                "Assign it to a designer in Custom designs."),
            cancellationToken).ConfigureAwait(false);
        return await GetAsync(design.Id, cancellationToken).ConfigureAwait(false);
    }

    public async Task<DesignRequestDto> AssignAsync(Guid id, AssignDesignerRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var design = await LoadAsync(id, cancellationToken).ConfigureAwait(false);
        var designer = await _designers.FindActiveAsync(request.DesignerId, cancellationToken).ConfigureAwait(false)
            ?? throw new NotFoundException("The designer does not exist or is revoked.", EngagementErrors.DesignerNotFound);

        var previous = design.DesignerId;
        design.Assign(request.DesignerId, _clock.UtcNow);
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);

        // "A new request arrives on the designer's WhatsApp".
        if (previous != designer.Id)
        {
            await NotifyDesignerAsync(_options.DesignAssignedKind, design, designer, null, cancellationToken).ConfigureAwait(false);
        }

        return await GetAsync(id, cancellationToken).ConfigureAwait(false);
    }

    /// <summary>Admin's "Log designer reminder": reminds the assigned designer about an open request.</summary>
    public async Task<LoggedNotice> RemindDesignerAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var design = await LoadAsync(id, cancellationToken).ConfigureAwait(false);
        if (!design.IsOpen || design.DesignerId is not { } designerId)
        {
            throw new ConflictException("Only open requests with a designer can be reminded.", EngagementErrors.NoDesigner);
        }

        var designer = (await _designers.FindManyAsync([designerId], cancellationToken).ConfigureAwait(false)).FirstOrDefault()
            ?? throw new NotFoundException("The designer no longer exists.", EngagementErrors.DesignerNotFound);
        return await NotifyDesignerAsync(_options.DesignerReminderKind, design, designer, null, cancellationToken).ConfigureAwait(false);
    }

    /// <summary>The designer's own request; any other request is reported as not found.</summary>
    public async Task<DesignRequestDto> GetForDesignerAsync(Guid designerId, Guid id, CancellationToken cancellationToken = default) =>
        (await ToDtosAsync([await LoadOwnAsync(designerId, id, cancellationToken).ConfigureAwait(false)], cancellationToken).ConfigureAwait(false))[0];

    /// <summary>"Design in progress": the designer starts an assigned request.</summary>
    public async Task<DesignRequestDto> StartAsync(Guid designerId, Guid id, CancellationToken cancellationToken = default)
    {
        var design = await LoadOwnAsync(designerId, id, cancellationToken).ConfigureAwait(false);
        design.ChangeStatus(DesignRequestStatus.InProgress, _clock.UtcNow);
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        return await GetAsync(id, cancellationToken).ConfigureAwait(false);
    }

    /// <summary>Attaches (or replaces) the final image; the request becomes "Ready to return".</summary>
    public async Task<DesignRequestDto> AttachResultAsync(
        Guid designerId, Guid id, AttachDesignResultRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var design = await LoadOwnAsync(designerId, id, cancellationToken).ConfigureAwait(false);
        if (design.Status != DesignRequestStatus.InProgress)
        {
            throw new DomainException("Start the design before attaching the final image.", EngagementErrors.InvalidTransition);
        }

        var owner = _currentUser.UserId ?? throw new InvalidOperationException("Uploads require a signed-in user.");
        var stored = await _files.CommitUploadAsync(_options.DesignResultPurpose, request.UploadKey, owner, cancellationToken).ConfigureAwait(false);

        string? replaced;
        try
        {
            replaced = design.AttachResult(stored.Key, _clock.UtcNow);
            await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        }
        catch
        {
            await _files.DeleteAsync(stored.Key, CancellationToken.None).ConfigureAwait(false);
            throw;
        }

        if (replaced is not null)
        {
            await _files.DeleteAsync(replaced, CancellationToken.None).ConfigureAwait(false);
        }

        return await GetAsync(id, cancellationToken).ConfigureAwait(false);
    }

    /// <summary>
    /// "Mark hotspots": the designer outlines the changeable areas of the customer's room photo
    /// and suggests designs (and a pick) for each; the request becomes "Ready to return".
    /// </summary>
    public async Task<DesignRequestDto> SetHotspotsAsync(Guid designerId, Guid id, SaveHotspotsRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var design = await LoadOwnAsync(designerId, id, cancellationToken).ConfigureAwait(false);
        await EnsureProductsExistAsync(DesignScene.ProductsOf(request.Hotspots), cancellationToken).ConfigureAwait(false);
        design.SetHotspots(request.Hotspots, _clock.UtcNow);
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        return await GetAsync(id, cancellationToken).ConfigureAwait(false);
    }

    /// <summary>
    /// "Publish to customer" in one step: saves the hotspots, returns the design and tells the
    /// customer (WhatsApp, email and the app). Nothing is saved if any part is refused.
    /// </summary>
    public async Task<DesignRequestDto> PublishAsync(Guid designerId, Guid id, SaveHotspotsRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var design = await LoadOwnAsync(designerId, id, cancellationToken).ConfigureAwait(false);
        await EnsureProductsExistAsync(DesignScene.ProductsOf(request.Hotspots), cancellationToken).ConfigureAwait(false);
        var now = _clock.UtcNow;
        design.SetHotspots(request.Hotspots, now);
        design.ChangeStatus(DesignRequestStatus.Delivered, now);
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        await NotifyCustomerAsync(_options.DesignReadyKind, design, cancellationToken).ConfigureAwait(false);
        return await GetAsync(id, cancellationToken).ConfigureAwait(false);
    }

    /// <summary>The customer saves versions of the returned room (the design on each hotspot).</summary>
    public async Task<DesignRequestDto> SaveLooksAsync(Guid customerUserId, Guid id, SaveLooksRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var design = await LoadAsync(id, cancellationToken).ConfigureAwait(false);
        if (design.CustomerUserId != customerUserId)
        {
            throw new NotFoundException($"Design request {id} was not found.", EngagementErrors.DesignNotFound);
        }

        await EnsureProductsExistAsync(request.Looks.SelectMany(l => (l.Assignments ?? new Dictionary<string, Guid>()).Values), cancellationToken).ConfigureAwait(false);
        design.SaveLooks(request.Looks, _clock.UtcNow);
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        return await GetAsync(id, cancellationToken).ConfigureAwait(false);
    }

    private async Task EnsureProductsExistAsync(IEnumerable<Guid> productIds, CancellationToken cancellationToken)
    {
        var ids = productIds.Where(g => g != Guid.Empty).Distinct().ToList();
        if (ids.Count == 0)
        {
            return;
        }

        var found = await _store.FindProductsAsync(ids, cancellationToken).ConfigureAwait(false);
        if (found.Count < ids.Count)
        {
            throw new DomainException("A chosen design is no longer in the catalogue. Choose another one.", EngagementErrors.InvalidScene);
        }
    }

    /// <summary>"Return to customer": delivers the design (needs the final image) and tells the customer.</summary>
    public async Task<DesignRequestDto> ReturnAsync(Guid designerId, Guid id, CancellationToken cancellationToken = default)
    {
        var design = await LoadOwnAsync(designerId, id, cancellationToken).ConfigureAwait(false);
        design.ChangeStatus(DesignRequestStatus.Delivered, _clock.UtcNow);
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        await NotifyCustomerAsync(_options.DesignReadyKind, design, cancellationToken).ConfigureAwait(false);
        return await GetAsync(id, cancellationToken).ConfigureAwait(false);
    }

    /// <summary>"Nudge end user" about an open request (e.g. to confirm the brief). Logged and sent in the background.</summary>
    public async Task<LoggedNotice> NudgeCustomerAsync(Guid designerId, Guid id, CancellationToken cancellationToken = default)
    {
        var design = await LoadOwnAsync(designerId, id, cancellationToken).ConfigureAwait(false);
        if (!design.IsOpen)
        {
            throw new ConflictException($"The request is already {design.Status}.", EngagementErrors.InvalidTransition);
        }

        return await NotifyCustomerAsync(_options.CustomerFollowUpKind, design, cancellationToken).ConfigureAwait(false);
    }

    private Task<LoggedNotice> NotifyDesignerAsync(string kind, DesignRequest design, DesignerRef designer, string? note, CancellationToken cancellationToken) =>
        _notices.LogAsync(
            new NoticeEntry(kind, $"{design.Code} {design.Title}", designer.Name, DesignRelatedType, design.Id, null, note,
                new NoticeContact(designer.Email, designer.WhatsApp, designer.Id)),
            cancellationToken);

    /// <summary>Tells the customer, by every channel of the kind: the mobile for WhatsApp, the account's email, the app.</summary>
    private async Task<LoggedNotice> NotifyCustomerAsync(string kind, DesignRequest design, CancellationToken cancellationToken)
    {
        var account = design.CustomerUserId is { } userId
            ? await _customers.FindAsync(userId, cancellationToken).ConfigureAwait(false)
            : null;
        return await _notices.LogAsync(
            new NoticeEntry(kind, $"{design.Code} {design.Title}", design.CustomerName, DesignRelatedType, design.Id, null, null,
                new NoticeContact(account?.Email, design.CustomerMobile ?? account?.Mobile, design.CustomerUserId)),
            cancellationToken).ConfigureAwait(false);
    }

    private async Task<DesignRequest> LoadOwnAsync(Guid designerId, Guid id, CancellationToken cancellationToken)
    {
        var design = await LoadAsync(id, cancellationToken).ConfigureAwait(false);
        return design.DesignerId == designerId
            ? design
            : throw new NotFoundException($"Design request {id} was not found.", EngagementErrors.DesignNotFound);
    }

    public async Task<DesignRequestDto> ChangeStatusAsync(Guid id, ChangeDesignStatusRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var design = await LoadAsync(id, cancellationToken).ConfigureAwait(false);
        design.ChangeStatus(request.Status, _clock.UtcNow);
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        return await GetAsync(id, cancellationToken).ConfigureAwait(false);
    }

    private async Task<List<DesignRequestDto>> ToDtosAsync(IReadOnlyList<DesignRequest> requests, CancellationToken cancellationToken)
    {
        var designers = (await _designers.FindManyAsync(requests.Where(r => r.DesignerId is not null).Select(r => r.DesignerId!.Value).Distinct().ToList(), cancellationToken)
            .ConfigureAwait(false)).ToDictionary(d => d.Id);

        var viewer = Guid.TryParse(_currentUser.UserId, out var id) ? id : (Guid?)null;
        var result = new List<DesignRequestDto>(requests.Count);
        foreach (var r in requests)
        {
            DesignerDto? designer = null;
            if (r.DesignerId is { } designerId)
            {
                var d = designers.GetValueOrDefault(designerId);
                designer = new DesignerDto(designerId, d?.Name, d?.EmployeeId);
            }

            result.Add(new DesignRequestDto(
                r.Id, r.Code, r.Title, r.Brief, r.CustomerName, r.CustomerMobile, r.PackageId, designer, r.Status,
                r.ReferenceImageKey is not null && r.IsReferenceVisibleTo(viewer) ? await _files.GetDownloadUrlAsync(r.ReferenceImageKey).ConfigureAwait(false) : null,
                r.RaisedAtUtc, r.StatusChangedAtUtc,
                r.ResultImageKey is not null && r.IsResultVisibleTo(viewer) ? await _files.GetDownloadUrlAsync(r.ResultImageKey).ConfigureAwait(false) : null,
                r.IsReadyToReturn, r.StartedAtUtc, r.DeliveredAtUtc, r.ReferenceImageKey is not null, r.ResultImageKey is not null,
                r.IsResultVisibleTo(viewer) ? r.Hotspots : [], r.IsResultVisibleTo(viewer) ? r.Looks : []));
        }

        return result;
    }

    private const string DesignRelatedType = "design-request";

    private async Task<DesignRequest> LoadAsync(Guid id, CancellationToken cancellationToken) =>
        await _requests.GetByIdAsync(id, cancellationToken).ConfigureAwait(false)
        ?? throw new NotFoundException($"Design request {id} was not found.", EngagementErrors.DesignNotFound);
}
