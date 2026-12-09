using Dekovino.Notifications.Contracts;
using FluentValidation;
using Microsoft.Extensions.Options;

namespace Dekovino.Customers.Application.Profiles;

/// <summary>"Share feedback": what it is about (a screen or module) and the note.</summary>
public sealed record FeedbackRequest(string Topic, string Note);

/// <summary>What a data-protection request asks for.</summary>
public enum DataRequestKind
{
    /// <summary>A copy of my data.</summary>
    Copy = 0,

    /// <summary>Delete my account and data.</summary>
    Delete = 1,
}

/// <summary>A data-protection request (DPDP); Admin handles it (the exact process is stakeholder question 38).</summary>
public sealed record DataRequest(DataRequestKind Kind, string? Note);

public sealed class FeedbackRequestValidator : AbstractValidator<FeedbackRequest>
{
    /// <summary>The note becomes a notice, whose text is at most 1000 characters (Notice.TextMaxLength).</summary>
    public const int NoteMaxLength = 1000;

    public FeedbackRequestValidator()
    {
        RuleFor(x => x.Topic).NotEmpty().MaximumLength(100);
        RuleFor(x => x.Note).NotEmpty().MaximumLength(NoteMaxLength);
    }
}

public sealed class DataRequestValidator : AbstractValidator<DataRequest>
{
    public DataRequestValidator()
    {
        RuleFor(x => x.Kind).IsInEnum();
        RuleFor(x => x.Note).MaximumLength(FeedbackRequestValidator.NoteMaxLength);
    }
}

/// <summary>Customer requests that Admin handles: feedback and data-protection requests (logged as notices to Admin).</summary>
public sealed class CustomerRequestService
{
    private readonly CustomerProfileService _profiles;
    private readonly INotificationLog _notices;
    private readonly CustomersOptions _options;

    public CustomerRequestService(CustomerProfileService profiles, INotificationLog notices, IOptions<CustomersOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        _profiles = profiles;
        _notices = notices;
        _options = options.Value;
    }

    public async Task<LoggedNotice> FeedbackAsync(Guid userId, FeedbackRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var customer = await _profiles.GetAsync(userId, cancellationToken).ConfigureAwait(false);
        return await _notices.LogAsync(
            new NoticeEntry(_options.FeedbackKind, request.Topic.Trim(), customer.Name ?? customer.Mobile, "customer", userId, null, request.Note.Trim()),
            cancellationToken).ConfigureAwait(false);
    }

    public async Task<LoggedNotice> DataRequestAsync(Guid userId, DataRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var customer = await _profiles.GetAsync(userId, cancellationToken).ConfigureAwait(false);
        var subject = request.Kind == DataRequestKind.Delete ? "Delete my account" : "A copy of my data";
        return await _notices.LogAsync(
            new NoticeEntry(_options.DataRequestKind, $"{subject} ({customer.Mobile})", customer.Name ?? customer.Mobile, "customer", userId, null,
                string.IsNullOrWhiteSpace(request.Note) ? null : request.Note.Trim()),
            cancellationToken).ConfigureAwait(false);
    }
}
