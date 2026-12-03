using Dekovino.BuildingBlocks.Abstractions.Errors;
using Dekovino.BuildingBlocks.Abstractions.Paging;
using Dekovino.BuildingBlocks.Abstractions.Persistence;
using Dekovino.BuildingBlocks.Abstractions.Specifications;
using Dekovino.Notifications.Domain;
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

    /// <summary>Text template; <c>{label}</c>, <c>{subject}</c>, <c>{recipient}</c> and <c>{note}</c> are filled in.</summary>
    public string Template { get; set; } = "{label} for {subject}. No message was sent.";
}

public sealed class NotificationsOptions
{
    public const string SectionName = "Notifications";

    public List<RequestKindOption> RequestKinds { get; set; } = [];
}

/// <summary>Commits changes to the Notifications module's data.</summary>
public interface INotificationsUnitOfWork : IUnitOfWork;

public sealed record NoticeDto(
    Guid Id, string Kind, string KindLabel, RecipientKind Recipient, string? RecipientName, string Subject,
    string? RelatedType, Guid? RelatedId, string Text, DeliveryStatus Delivery, string? LoggedBy, DateTimeOffset CreatedAtUtc);

public sealed record RequestKindDto(string Key, string Label, RecipientKind Recipient);

public sealed record SearchNoticesQuery(RecipientKind? Recipient, string? Kind, string? RelatedType, Guid? RelatedId, string? Search, int PageNumber, int PageSize);

/// <summary>
/// "Log … request" from any screen. <see cref="Kind"/> is a configured request kind;
/// <see cref="Subject"/> names the record (e.g. "ORD-00012"); <see cref="RelatedType"/>
/// and <see cref="RelatedId"/> link back to it.
/// </summary>
public sealed record LogRequest(string Kind, string Subject, string? RecipientName, string? RelatedType, Guid? RelatedId, string? Note);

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
        RuleFor(x => x.Note).MaximumLength(500);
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

/// <summary>The Notifications screen (newest first) and the "Log … request" buttons.</summary>
public sealed class NoticeService
{
    private readonly IRepository<Notice> _notices;
    private readonly INotificationsUnitOfWork _unitOfWork;
    private readonly NotificationsOptions _options;

    public NoticeService(IRepository<Notice> notices, INotificationsUnitOfWork unitOfWork, IOptions<NotificationsOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        _notices = notices;
        _unitOfWork = unitOfWork;
        _options = options.Value;
    }

    public IReadOnlyList<RequestKindDto> Kinds() => _options.RequestKinds.Select(k => new RequestKindDto(k.Key, k.Label, k.Recipient)).ToList();

    public async Task<PagedResult<NoticeDto>> SearchAsync(SearchNoticesQuery query, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(query);
        var page = await _notices.PageAsync(new SearchNoticesSpec(query), query.PageNumber, query.PageSize, cancellationToken).ConfigureAwait(false);
        return new PagedResult<NoticeDto>(page.Items.Select(ToDto).ToList(), page.TotalCount, page.PageNumber, page.PageSize);
    }

    public async Task<NoticeDto> LogAsync(LogRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var kind = Find(request.Kind) ?? throw new BadRequestException($"Unknown request kind '{request.Kind}'.", "notifications.unknown_kind");

        var text = kind.Template
            .Replace("{label}", kind.Label, StringComparison.Ordinal)
            .Replace("{subject}", request.Subject.Trim(), StringComparison.Ordinal)
            .Replace("{recipient}", request.RecipientName?.Trim() ?? kind.Recipient.ToString(), StringComparison.Ordinal)
            .Replace("{note}", request.Note?.Trim() ?? string.Empty, StringComparison.Ordinal)
            .Trim();

        var notice = Notice.Log(kind.Key, kind.Recipient, request.RecipientName, request.Subject, request.RelatedType, request.RelatedId, text);
        await _notices.AddAsync(notice, cancellationToken).ConfigureAwait(false);
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        return ToDto(notice);
    }

    private RequestKindOption? Find(string key) =>
        _options.RequestKinds.Find(k => string.Equals(k.Key, key?.Trim(), StringComparison.OrdinalIgnoreCase));

    private NoticeDto ToDto(Notice n) => new(
        n.Id, n.Kind, Find(n.Kind)?.Label ?? n.Kind, n.Recipient, n.RecipientName, n.Subject, n.RelatedType, n.RelatedId, n.Text,
        n.Delivery, n.CreatedBy, n.CreatedAtUtc);
}
