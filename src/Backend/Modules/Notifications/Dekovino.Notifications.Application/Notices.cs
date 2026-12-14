using Dekovino.BuildingBlocks.Abstractions.Errors;
using Dekovino.BuildingBlocks.Abstractions.Paging;
using Dekovino.BuildingBlocks.Abstractions.Persistence;
using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Abstractions.Specifications;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.Notifications.Application.Delivery;
using Dekovino.Notifications.Contracts;
using Dekovino.Notifications.Domain;
using Dekovino.Partners.Contracts;
using FluentValidation;
using Microsoft.Extensions.Options;

namespace Dekovino.Notifications.Application;

/// <summary>A kind of logged request, bound from <c>Notifications:RequestKinds</c>.</summary>
public sealed class RequestKindOption
{
    public string Key { get; set; } = string.Empty;

    public string Label { get; set; } = string.Empty;

    /// <summary>Who the request is for.</summary>
    public RecipientKind Recipient { get; set; }

    /// <summary>The log line; <c>{label}</c>, <c>{subject}</c>, <c>{recipient}</c> and <c>{note}</c> are filled in.</summary>
    public string Template { get; set; } = "{label} for {subject}.";

    /// <summary>The messages this kind sends, per channel (none: the notice is only logged).</summary>
    public ChannelTemplates? Channels { get; set; }
}

public sealed class NotificationsOptions
{
    public const string SectionName = "Notifications";

    public List<RequestKindOption> RequestKinds { get; set; } = [];

    /// <summary>Request kinds a client may send to Admin from the client portal (e.g. password reset, contact change).</summary>
    public List<string> ClientRequestKinds { get; set; } = [];
}

/// <summary>Commits changes to the Notifications module's data.</summary>
public interface INotificationsUnitOfWork : IUnitOfWork;

public sealed record NoticeDto(
    Guid Id, string Kind, string KindLabel, RecipientKind Recipient, string? RecipientName, string Subject,
    string? RelatedType, Guid? RelatedId, Guid? ClientId, string Text, DeliveryStatus Delivery, string? LoggedBy, DateTimeOffset CreatedAtUtc,
    DateTimeOffset? AcknowledgedAtUtc)
{
    /// <summary>
    /// How the notice's email, SMS, WhatsApp and app messages went (admin list only): <c>None</c> (shown in the app only),
    /// <c>Waiting</c>, <c>Sent</c> or <c>Failed</c> (any message gave up).
    /// </summary>
    public string DeliveryState { get; init; } = "None";
}

public sealed record RequestKindDto(string Key, string Label, RecipientKind Recipient);

public sealed record SearchNoticesQuery(RecipientKind? Recipient, string? Kind, string? RelatedType, Guid? RelatedId, string? Search, int PageNumber, int PageSize);

/// <summary>
/// "Log … request" from any screen. <see cref="Kind"/> is a configured request kind;
/// <see cref="Subject"/> names the record (e.g. "ORD-00012"); <see cref="RelatedType"/>
/// and <see cref="RelatedId"/> link back to it. <see cref="ClientId"/> names the client
/// it concerns (defaults to <see cref="RelatedId"/> when <see cref="RelatedType"/> is
/// <c>client</c>), so client-facing notices show in that client's portal.
/// </summary>
public sealed record LogRequest(string Kind, string Subject, string? RecipientName, string? RelatedType, Guid? RelatedId, string? Note, Guid? ClientId = null);

/// <summary>A client's request to Admin from the client portal (kind from <c>Notifications:ClientRequestKinds</c>).</summary>
public sealed record ClientRequest(string Kind, string? Note);

public sealed class LogRequestValidator : AbstractValidator<LogRequest>
{
    public LogRequestValidator(IOptions<NotificationsOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        var kinds = options.Value.RequestKinds.Select(k => k.Key).ToHashSet(StringComparer.OrdinalIgnoreCase);
        RuleFor(x => x.Kind).NotEmpty().Must(kinds.Contains).WithMessage($"Use one of: {string.Join(", ", kinds)}.");
        RuleFor(x => x.Subject).NotEmpty().MaximumLength(Notice.SubjectMaxLength);
        RuleFor(x => x.RecipientName).MaximumLength(Notice.NameMaxLength);
        RuleFor(x => x.RelatedType).MaximumLength(Notice.TypeMaxLength).Matches("^[a-z][a-z0-9-]*$").When(x => !string.IsNullOrWhiteSpace(x.RelatedType));
        RuleFor(x => x.Note).MaximumLength(NoticeService.NoteMaxLength);
    }
}

public sealed class ClientRequestValidator : AbstractValidator<ClientRequest>
{
    public ClientRequestValidator(IOptions<NotificationsOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        var kinds = options.Value.ClientRequestKinds.ToHashSet(StringComparer.OrdinalIgnoreCase);
        RuleFor(x => x.Kind).NotEmpty().Must(kinds.Contains).WithMessage($"Use one of: {string.Join(", ", kinds)}.");
        RuleFor(x => x.Note).MaximumLength(NoticeService.NoteMaxLength);
    }
}

internal sealed class SearchNoticesSpec : Specification<Notice>
{
    public SearchNoticesSpec(SearchNoticesQuery query)
    {
        if (query.Recipient is { } recipient)
        {
            AddCriteria(n => n.Recipient == recipient);
        }

        if (!string.IsNullOrWhiteSpace(query.Kind))
        {
            var kind = query.Kind.Trim();
            AddCriteria(n => n.Kind == kind);
        }

        if (!string.IsNullOrWhiteSpace(query.RelatedType))
        {
            var type = query.RelatedType.Trim();
            AddCriteria(n => n.RelatedType == type);
        }

        if (query.RelatedId is { } relatedId)
        {
            AddCriteria(n => n.RelatedId == relatedId);
        }

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = query.Search.Trim();
            AddCriteria(n => n.Subject.Contains(term) || n.Text.Contains(term) || (n.RecipientName != null && n.RecipientName.Contains(term)));
        }

        AddOrderByDescending(n => n.CreatedAtUtc);
        AddOrderBy(n => n.Id);
        ApplyNoTracking();
        ApplyPaging(query.PageNumber, query.PageSize);
    }
}

/// <summary>A user's own notices (designer, dealer, customer), newest first.</summary>
internal sealed class UserNoticesSpec : Specification<Notice>
{
    public UserNoticesSpec(Guid userId, bool? pendingOnly, int pageNumber, int pageSize)
    {
        AddCriteria(n => n.RecipientUserId == userId);
        if (pendingOnly is true)
        {
            AddCriteria(n => n.AcknowledgedAtUtc == null);
        }

        AddOrderByDescending(n => n.CreatedAtUtc);
        AddOrderBy(n => n.Id);
        ApplyNoTracking();
        ApplyPaging(pageNumber, pageSize);
    }
}

/// <summary>Notices for a client, from Admin or the platform (the client portal's "Notifications").</summary>
internal sealed class ClientNoticesSpec : Specification<Notice>
{
    public ClientNoticesSpec(Guid clientId, bool? pendingOnly, int pageNumber, int pageSize)
    {
        AddCriteria(n => n.ClientId == clientId && n.Recipient == RecipientKind.Client);
        if (pendingOnly is true)
        {
            AddCriteria(n => n.AcknowledgedAtUtc == null);
        }

        AddOrderByDescending(n => n.CreatedAtUtc);
        AddOrderBy(n => n.Id);
        ApplyNoTracking();
        ApplyPaging(pageNumber, pageSize);
    }
}

internal sealed class LastLoggedSpec : Specification<Notice, LastLoggedRow>
{
    public LastLoggedSpec(string kind, IReadOnlyCollection<Guid> relatedIds)
    {
        AddCriteria(n => n.Kind == kind && n.RelatedId != null && relatedIds.Contains(n.RelatedId.Value));
        ApplySelector(n => new LastLoggedRow(n.RelatedId!.Value, n.CreatedAtUtc));
        ApplyNoTracking();
    }
}

internal sealed record NoticeDeliveryState(Guid NoticeId, DeliveryState State);

internal sealed class DeliveryStatesOfNoticesSpec : Specification<NoticeDelivery, NoticeDeliveryState>
{
    public DeliveryStatesOfNoticesSpec(IReadOnlyCollection<Guid> noticeIds)
    {
        AddCriteria(d => noticeIds.Contains(d.NoticeId));
        ApplySelector(d => new NoticeDeliveryState(d.NoticeId, d.State));
        ApplyNoTracking();
    }
}

internal sealed record LastLoggedRow(Guid RelatedId, DateTimeOffset CreatedAtUtc);

/// <summary>
/// The notification log: the Super Admin "Notifications" screen and its "Log … request"
/// buttons, the client portal's notices and requests to Admin, and
/// <see cref="INotificationLog"/> for other modules' events. Logging a notice also queues
/// its messages (email, SMS, WhatsApp, push) in the same transaction; the delivery
/// dispatcher sends them in the background, so no request waits for a provider.
/// </summary>
public sealed class NoticeService : INotificationLog
{
    public const int NoteMaxLength = 500;
    public const string ClientRelatedType = "client";

    private readonly IRepository<Notice> _notices;
    private readonly IRepository<NoticeDelivery> _deliveries;
    private readonly DeliveryPlanner _planner;
    private readonly DeliverySignal _signal;
    private readonly INotificationsUnitOfWork _unitOfWork;
    private readonly IClientDirectory _clients;
    private readonly IClock _clock;
    private readonly ICurrentUser _currentUser;
    private readonly NotificationsOptions _options;

    public NoticeService(
        IRepository<Notice> notices,
        IRepository<NoticeDelivery> deliveries,
        DeliveryPlanner planner,
        DeliverySignal signal,
        INotificationsUnitOfWork unitOfWork,
        IClientDirectory clients,
        IClock clock,
        ICurrentUser currentUser,
        IOptions<NotificationsOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        _notices = notices;
        _deliveries = deliveries;
        _planner = planner;
        _signal = signal;
        _unitOfWork = unitOfWork;
        _clients = clients;
        _clock = clock;
        _currentUser = currentUser;
        _options = options.Value;
    }

    public IReadOnlyList<RequestKindDto> Kinds() => _options.RequestKinds.Select(ToKindDto).ToList();

    /// <summary>The request kinds a client may send to Admin.</summary>
    public IReadOnlyList<RequestKindDto> ClientRequestKinds() =>
        _options.ClientRequestKinds.Select(Find).OfType<RequestKindOption>().Select(ToKindDto).ToList();

    public async Task<PagedResult<NoticeDto>> SearchAsync(SearchNoticesQuery query, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(query);
        var page = await _notices.PageAsync(new SearchNoticesSpec(query), query.PageNumber, query.PageSize, cancellationToken).ConfigureAwait(false);
        var states = await _deliveries.ListAsync(new DeliveryStatesOfNoticesSpec(page.Items.Select(n => n.Id).ToList()), cancellationToken).ConfigureAwait(false);
        var byNotice = states.GroupBy(s => s.NoticeId).ToDictionary(g => g.Key, g => g.Select(s => s.State).ToList());
        return new PagedResult<NoticeDto>(
            page.Items.Select(n => ToDto(n) with { DeliveryState = StateOf(byNotice.GetValueOrDefault(n.Id)) }).ToList(), page.TotalCount, page.PageNumber, page.PageSize);
    }

    public Task<NoticeDto> LogAsync(LogRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var clientId = request.ClientId
            ?? (string.Equals(request.RelatedType?.Trim(), ClientRelatedType, StringComparison.Ordinal) ? request.RelatedId : null);
        return AddAsync(request.Kind, request.Subject, request.RecipientName, request.RelatedType, request.RelatedId, clientId, request.Note, null,
            cancellationToken);
    }

    /// <summary>The client's own notices (Admin's messages and platform events for the client), newest first.</summary>
    public async Task<PagedResult<NoticeDto>> SearchForClientAsync(
        Guid clientId, bool? pendingOnly, int pageNumber, int pageSize, CancellationToken cancellationToken = default)
    {
        var page = await _notices.PageAsync(new ClientNoticesSpec(clientId, pendingOnly, pageNumber, pageSize), pageNumber, pageSize, cancellationToken)
            .ConfigureAwait(false);
        return new PagedResult<NoticeDto>(page.Items.Select(ToDto).ToList(), page.TotalCount, page.PageNumber, page.PageSize);
    }

    /// <summary>"Acknowledge": only the client's own client-facing notices; others are reported as not found.</summary>
    public async Task<NoticeDto> AcknowledgeForClientAsync(Guid clientId, Guid id, CancellationToken cancellationToken = default)
    {
        var notice = await _notices.GetByIdAsync(id, cancellationToken).ConfigureAwait(false);
        if (notice is null || notice.ClientId != clientId || notice.Recipient != RecipientKind.Client)
        {
            throw new NotFoundException($"Notification {id} was not found.", "notifications.not_found");
        }

        notice.Acknowledge(_clock.UtcNow, _currentUser.UserName ?? _currentUser.UserId);
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        return ToDto(notice);
    }

    /// <summary>The signed-in user's own notices (the bell of the designer portal and the apps).</summary>
    public async Task<PagedResult<NoticeDto>> SearchForUserAsync(
        Guid userId, bool? pendingOnly, int pageNumber, int pageSize, CancellationToken cancellationToken = default)
    {
        var page = await _notices.PageAsync(new UserNoticesSpec(userId, pendingOnly, pageNumber, pageSize), pageNumber, pageSize, cancellationToken)
            .ConfigureAwait(false);
        return new PagedResult<NoticeDto>(page.Items.Select(ToDto).ToList(), page.TotalCount, page.PageNumber, page.PageSize);
    }

    /// <summary>Acknowledges one of the user's own notices; any other notice is reported as not found.</summary>
    public async Task<NoticeDto> AcknowledgeForUserAsync(Guid userId, Guid id, CancellationToken cancellationToken = default)
    {
        var notice = await _notices.GetByIdAsync(id, cancellationToken).ConfigureAwait(false);
        if (notice is null || notice.RecipientUserId != userId)
        {
            throw new NotFoundException($"Notification {id} was not found.", "notifications.not_found");
        }

        notice.Acknowledge(_clock.UtcNow, _currentUser.UserName ?? _currentUser.UserId);
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        return ToDto(notice);
    }

    /// <summary>A client's request to Admin (e.g. reset our password, change our email), logged against the client.</summary>
    public async Task<NoticeDto> RequestFromClientAsync(Guid clientId, ClientRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        if (!_options.ClientRequestKinds.Contains(request.Kind?.Trim() ?? string.Empty, StringComparer.OrdinalIgnoreCase))
        {
            throw new BadRequestException($"Clients can't send '{request.Kind}' requests.", "notifications.unknown_kind");
        }

        var client = await _clients.FindAsync(clientId, cancellationToken).ConfigureAwait(false)
            ?? throw new NotFoundException($"Client {clientId} was not found.", "notifications.client_not_found");
        return await AddAsync(request.Kind!, $"{client.Code} {client.Name}", null, ClientRelatedType, client.Id, client.Id, request.Note, null,
            cancellationToken).ConfigureAwait(false);
    }

    async Task<LoggedNotice> INotificationLog.LogAsync(NoticeEntry entry, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(entry);
        var notice = await AddAsync(entry.Kind, entry.Subject, entry.RecipientName, entry.RelatedType, entry.RelatedId, entry.ClientId, entry.Note,
            entry.Contact, cancellationToken, entry.Attachment).ConfigureAwait(false);
        return new LoggedNotice(notice.Id, notice.Kind, notice.Text, notice.CreatedAtUtc, notice.LoggedBy);
    }

    public async Task<IReadOnlyDictionary<Guid, DateTimeOffset>> LastLoggedAsync(
        string kind, IReadOnlyCollection<Guid> relatedIds, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(relatedIds);
        if (relatedIds.Count == 0 || string.IsNullOrWhiteSpace(kind))
        {
            return new Dictionary<Guid, DateTimeOffset>();
        }

        var rows = await _notices.ListAsync(new LastLoggedSpec(kind.Trim(), relatedIds.Distinct().ToList()), cancellationToken).ConfigureAwait(false);
        return rows.GroupBy(r => r.RelatedId).ToDictionary(g => g.Key, g => g.Max(r => r.CreatedAtUtc));
    }

    private async Task<NoticeDto> AddAsync(
        string kindKey, string subject, string? recipientName, string? relatedType, Guid? relatedId, Guid? clientId, string? note,
        NoticeContact? contact, CancellationToken cancellationToken, NoticeAttachment? attachment = null)
    {
        var kind = Find(kindKey) ?? throw new BadRequestException($"Unknown request kind '{kindKey}'.", "notifications.unknown_kind");

        // Subjects are built from record names by other modules ("CODE Name"); keep them within the column.
        subject = subject.Trim();
        if (subject.Length > Notice.SubjectMaxLength)
        {
            subject = subject[..Notice.SubjectMaxLength];
        }

        var values = new TemplateValues(kind.Label, subject, recipientName?.Trim() ?? kind.Recipient.ToString(), note?.Trim() ?? string.Empty);
        var notice = Notice.Log(kind.Key, kind.Recipient, recipientName, subject, relatedType, relatedId, clientId,
            NoticeDelivery.Clip(values.Render(kind.Template), Notice.TextMaxLength), contact?.UserId);
        await _notices.AddAsync(notice, cancellationToken).ConfigureAwait(false);

        // Outbox: the messages are saved with the notice (one transaction) and sent in the background.
        var deliveries = await _planner.PlanAsync(notice, kind.Channels, values, contact, cancellationToken, attachment).ConfigureAwait(false);
        foreach (var delivery in deliveries)
        {
            await _deliveries.AddAsync(delivery, cancellationToken).ConfigureAwait(false);
        }

        if (deliveries.Count > 0)
        {
            notice.MarkQueued();
        }

        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        if (deliveries.Count > 0)
        {
            _signal.Notify();
        }

        return ToDto(notice);
    }

    private RequestKindOption? Find(string? key) =>
        _options.RequestKinds.Find(k => string.Equals(k.Key, key?.Trim(), StringComparison.OrdinalIgnoreCase));

    private static RequestKindDto ToKindDto(RequestKindOption k) => new(k.Key, k.Label, k.Recipient);

    private static string StateOf(List<DeliveryState>? states) =>
        states is null || states.Count == 0 ? "None"
        : states.Contains(DeliveryState.Failed) ? "Failed"
        : states.Contains(DeliveryState.Pending) ? "Waiting" : "Sent";

    private NoticeDto ToDto(Notice n) => new(
        n.Id, n.Kind, Find(n.Kind)?.Label ?? n.Kind, n.Recipient, n.RecipientName, n.Subject, n.RelatedType, n.RelatedId, n.ClientId, n.Text,
        n.Delivery, n.CreatedBy, n.CreatedAtUtc, n.AcknowledgedAtUtc);
}
