namespace Dekovino.Notifications.Contracts;

/// <summary>
/// A notice another module logs about one of its records. <see cref="Kind"/> is a
/// configured request kind (<c>Notifications:RequestKinds</c>), which also decides the
/// recipient. <see cref="ClientId"/> names the client the notice concerns, so the
/// client portal can show the client's own notices.
/// </summary>
public sealed record NoticeEntry(
    string Kind,
    string Subject,
    string? RecipientName,
    string RelatedType,
    Guid RelatedId,
    Guid? ClientId,
    string? Note = null);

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
