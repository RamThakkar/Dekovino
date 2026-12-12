using Dekovino.BuildingBlocks.Abstractions.Entities;
using Dekovino.BuildingBlocks.Abstractions.Errors;
using Dekovino.BuildingBlocks.Abstractions.Messaging;

namespace Dekovino.Notifications.Domain;

public enum DeliveryState
{
    /// <summary>Waiting to be sent (first attempt or a retry at <see cref="NoticeDelivery.NextAttemptAtUtc"/>).</summary>
    Pending = 0,

    Sent = 1,

    /// <summary>Gave up: a permanent error, or every attempt failed. Kept for support (dead letter).</summary>
    Failed = 2,
}

/// <summary>
/// One message of a notice on one channel to one address: the outbox row. It is saved
/// in the same transaction as its <see cref="Notice"/> and sent later by the delivery
/// dispatcher, so a request never waits for a provider. Content is rendered when queued.
/// The dispatcher claims rows with a lease (<see cref="LeaseToken"/>), so several
/// instances can run side by side and a crashed one's rows are picked up again.
/// </summary>
public sealed class NoticeDelivery : Entity, IAggregateRoot
{
    public const int AddressMaxLength = 256;
    public const int SubjectMaxLength = 200;
    public const int BodyMaxLength = 4000;
    public const int TemplateMaxLength = 128;
    public const int ErrorMaxLength = 1000;

    private NoticeDelivery()
    {
        Address = string.Empty;
        Body = string.Empty;
    }

    public Guid NoticeId { get; private set; }

    public MessageChannel Channel { get; private set; }

    /// <summary>Email address, E.164 mobile number or push token.</summary>
    public string Address { get; private set; }

    public string? Subject { get; private set; }

    public string Body { get; private set; }

    /// <summary>Provider-approved template (WhatsApp), with its language and positional parameters (JSON array).</summary>
    public string? TemplateName { get; private set; }

    public string? TemplateLanguage { get; private set; }

    public string? TemplateParameters { get; private set; }

    /// <summary>Push data (JSON object), e.g. a deep link.</summary>
    public string? Data { get; private set; }

    public DeliveryState State { get; private set; }

    public int Attempts { get; private set; }

    public DateTimeOffset NextAttemptAtUtc { get; private set; }

    public Guid? LeaseToken { get; private set; }

    public DateTimeOffset? LeaseUntilUtc { get; private set; }

    public string? Provider { get; private set; }

    public string? ProviderMessageId { get; private set; }

    public string? LastError { get; private set; }

    public DateTimeOffset CreatedAtUtc { get; private set; }

    public DateTimeOffset? CompletedAtUtc { get; private set; }

    public static NoticeDelivery Queue(
        Guid noticeId, MessageChannel channel, string address, string? subject, string body,
        string? templateName, string? templateLanguage, string? templateParameters, string? data, DateTimeOffset now)
    {
        if (noticeId == Guid.Empty || string.IsNullOrWhiteSpace(address) || !Enum.IsDefined(channel))
        {
            throw new DomainException("A delivery needs a notice, a channel and an address.", "notifications.invalid_delivery");
        }

        return new NoticeDelivery
        {
            Id = Guid.CreateVersion7(),
            NoticeId = noticeId,
            Channel = channel,
            Address = Clip(address.Trim(), AddressMaxLength),
            Subject = subject is null ? null : Clip(subject, SubjectMaxLength),
            Body = Clip(body ?? string.Empty, BodyMaxLength),
            TemplateName = templateName is null ? null : Clip(templateName, TemplateMaxLength),
            TemplateLanguage = templateLanguage,
            TemplateParameters = templateParameters,
            Data = data,
            State = DeliveryState.Pending,
            NextAttemptAtUtc = now,
            CreatedAtUtc = now,
        };
    }

    /// <summary>
    /// Support's "Retry": puts a message that gave up back in the queue, with fresh attempts, so the
    /// dispatcher sends it again. Only a failed message can be retried.
    /// </summary>
    public void Requeue(DateTimeOffset now)
    {
        if (State != DeliveryState.Failed)
        {
            throw new DomainException("Only a failed message can be retried.", "notifications.not_failed");
        }

        State = DeliveryState.Pending;
        Attempts = 0;
        NextAttemptAtUtc = now;
        CompletedAtUtc = null;
        LeaseToken = null;
        LeaseUntilUtc = null;
    }

    public static string Clip(string value, int max) => (value ?? throw new ArgumentNullException(nameof(value))).Length <= max ? value : value[..max];
}

/// <summary>A device of a signed-in user that receives push notifications (an Expo push token).</summary>
public sealed class PushDevice : Entity, IAggregateRoot
{
    public const int TokenMaxLength = 200;
    public const int PlatformMaxLength = 16;

    private PushDevice()
    {
        Token = string.Empty;
        Platform = string.Empty;
    }

    public Guid UserId { get; private set; }

    public string Token { get; private set; }

    /// <summary><c>ios</c> or <c>android</c>.</summary>
    public string Platform { get; private set; }

    public DateTimeOffset RegisteredAtUtc { get; private set; }

    public DateTimeOffset LastSeenAtUtc { get; private set; }

    public static PushDevice Register(Guid userId, string token, string platform, DateTimeOffset now) =>
        userId == Guid.Empty || string.IsNullOrWhiteSpace(token)
            ? throw new DomainException("A device needs a user and a token.", "notifications.invalid_device")
            : new PushDevice
            {
                Id = Guid.CreateVersion7(),
                UserId = userId,
                Token = token.Trim(),
                Platform = (platform ?? throw new ArgumentNullException(nameof(platform))).Trim().ToLowerInvariant(),
                RegisteredAtUtc = now,
                LastSeenAtUtc = now,
            };

    /// <summary>The same token signed in again (possibly as another user on a shared device).</summary>
    public void Refresh(Guid userId, string platform, DateTimeOffset now)
    {
        ArgumentNullException.ThrowIfNull(platform);
        UserId = userId;
        Platform = platform.Trim().ToLowerInvariant();
        LastSeenAtUtc = now;
    }
}
