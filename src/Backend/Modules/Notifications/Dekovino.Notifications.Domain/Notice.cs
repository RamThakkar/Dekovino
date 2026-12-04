using Dekovino.BuildingBlocks.Abstractions.Entities;
using Dekovino.BuildingBlocks.Abstractions.Errors;

namespace Dekovino.Notifications.Domain;

/// <summary>Who a notice is for (the portal's recipient column).</summary>
public enum RecipientKind
{
    Admin = 0,
    Client = 1,
    Dealer = 2,
    Designer = 3,
    Customer = 4,
}

/// <summary>
/// Logged: recorded only (no channel configured for the kind, or no address).
/// Queued: messages were queued for delivery (see the notice's deliveries for each one's state).
/// </summary>
public enum DeliveryStatus
{
    Logged = 0,
    Queued = 1,
}

/// <summary>
/// One entry of the notification log: a "Log … request" action from a portal
/// screen (password reset, login email, escalation, follow-up, reminder) or an
/// event another module records (password changed, account created). It names the
/// record it is about and, when it concerns one, the client, so the client portal
/// shows the client its own notices. Nothing is sent until a delivery provider is chosen.
/// </summary>
public sealed class Notice : Entity, IAggregateRoot, IAuditableEntity
{
    public const int KindMaxLength = 64;
    public const int TextMaxLength = 1000;
    public const int NameMaxLength = 200;
    public const int SubjectMaxLength = 200;
    public const int TypeMaxLength = 64;

    private Notice()
    {
        Kind = string.Empty;
        Text = string.Empty;
        Subject = string.Empty;
    }

    /// <summary>Request kind key from <c>Notifications:RequestKinds</c>.</summary>
    public string Kind { get; private set; }

    public RecipientKind Recipient { get; private set; }

    /// <summary>The recipient's display name, e.g. a client or dealer name.</summary>
    public string? RecipientName { get; private set; }

    /// <summary>What the notice is about, as shown (e.g. "ORD-00012" or "CLI-0001 Sample Surface Co.").</summary>
    public string Subject { get; private set; }

    /// <summary>Type of the related record (e.g. <c>order</c>, <c>client</c>), for links.</summary>
    public string? RelatedType { get; private set; }

    public Guid? RelatedId { get; private set; }

    /// <summary>The client this notice concerns (not a tenant filter: Admin notices have none).</summary>
    public Guid? ClientId { get; private set; }

    /// <summary>The user account it is for (a designer, dealer or customer), for their own notification list.</summary>
    public Guid? RecipientUserId { get; private set; }

    /// <summary>When the recipient acknowledged it in their portal; null while pending.</summary>
    public DateTimeOffset? AcknowledgedAtUtc { get; private set; }

    public string? AcknowledgedBy { get; private set; }

    public string Text { get; private set; }

    public DeliveryStatus Delivery { get; private set; }

    public DateTimeOffset CreatedAtUtc { get; set; }

    public string? CreatedBy { get; set; }

    public DateTimeOffset? ModifiedAtUtc { get; set; }

    public string? ModifiedBy { get; set; }

    public static Notice Log(
        string kind, RecipientKind recipient, string? recipientName, string subject, string? relatedType, Guid? relatedId, Guid? clientId,
        string text, Guid? recipientUserId = null) =>
        new()
        {
            Id = Guid.CreateVersion7(),
            Kind = Required(kind, KindMaxLength, "Kind"),
            Recipient = Enum.IsDefined(recipient) ? recipient : throw new DomainException("Unknown recipient.", "notifications.invalid_recipient"),
            RecipientName = Optional(recipientName, NameMaxLength, "Recipient name"),
            Subject = Required(subject, SubjectMaxLength, "Subject"),
            RelatedType = Optional(relatedType, TypeMaxLength, "Related type"),
            RelatedId = relatedId,
            ClientId = clientId,
            RecipientUserId = recipientUserId,
            Text = Required(text, TextMaxLength, "Text"),
            Delivery = DeliveryStatus.Logged,
        };

    /// <summary>Messages were queued for this notice.</summary>
    public void MarkQueued() => Delivery = DeliveryStatus.Queued;

    /// <summary>Marks the notice as seen by its recipient (idempotent: the first acknowledgement is kept).</summary>
    public void Acknowledge(DateTimeOffset now, string? by)
    {
        if (AcknowledgedAtUtc is not null)
        {
            return;
        }

        AcknowledgedAtUtc = now;
        AcknowledgedBy = Optional(by, NameMaxLength, "Acknowledged by");
    }

    private static string Required(string? value, int max, string field) =>
        Optional(value, max, field) ?? throw new DomainException($"{field} is required.", "notifications.required_field");

    private static string? Optional(string? value, int max, string field)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            return null;
        }

        var trimmed = value.Trim();
        return trimmed.Length <= max ? trimmed : throw new DomainException($"{field} is too long.", "notifications.field_too_long");
    }
}
