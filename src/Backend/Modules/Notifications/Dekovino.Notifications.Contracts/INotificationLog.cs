namespace Dekovino.Notifications.Contracts;

/// <summary>Where a notice's messages go: an email address, a mobile number (SMS, WhatsApp) the user whose devices get push, and their name (used when the notice names no one).</summary>
public sealed record NoticeContact(string? Email, string? Mobile, Guid? UserId = null, string? Name = null);

/// <summary>
/// A notice another module logs about one of its records. <see cref="Kind"/> is a
/// configured request kind (<c>Notifications:RequestKinds</c>), which also decides the
/// recipient and the channels. <see cref="ClientId"/> names the client the notice
/// concerns, so the client portal can show the client's own notices. <see cref="Contact"/>
/// is the recipient's contact when the caller knows it (otherwise it is looked up for
/// Admin, clients and dealers). Messages are sent in the background; logging never waits for them.
/// </summary>
public sealed record NoticeEntry(
    string Kind,
    string Subject,
    string? RecipientName,
    string RelatedType,
    Guid RelatedId,
    Guid? ClientId,
    string? Note = null,
    NoticeContact? Contact = null,
    NoticeAttachment? Attachment = null);

/// <summary>A file stored in the platform storage that the notice's email carries as an attachment (for example a tax invoice PDF).</summary>
public sealed record NoticeAttachment(string StorageKey, string FileName);

/// <summary>A logged notice as the caller sees it.</summary>
public sealed record LoggedNotice(Guid Id, string Kind, string Text, DateTimeOffset LoggedAtUtc, string? LoggedBy);

/// <summary>The notification log, for other modules. Nothing is sent yet; notices are recorded.</summary>
public interface INotificationLog
{
    /// <summary>Records <paramref name="entry"/>; throws for an unknown kind.</summary>
    Task<LoggedNotice> LogAsync(NoticeEntry entry, CancellationToken cancellationToken = default);

    /// <summary>When a notice of <paramref name="kind"/> was last logged for each of <paramref name="relatedIds"/> (missing = never).</summary>
    Task<IReadOnlyDictionary<Guid, DateTimeOffset>> LastLoggedAsync(
        string kind, IReadOnlyCollection<Guid> relatedIds, CancellationToken cancellationToken = default);
}
