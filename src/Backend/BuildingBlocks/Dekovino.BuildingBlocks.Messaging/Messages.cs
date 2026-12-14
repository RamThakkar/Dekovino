using Dekovino.BuildingBlocks.Abstractions.Messaging;

namespace Dekovino.BuildingBlocks.Messaging;

/// <summary>
/// One message to one recipient, already rendered.
/// <list type="bullet">
/// <item><see cref="To"/>: an email address, an E.164 mobile number (SMS, WhatsApp) or a device push token.</item>
/// <item><see cref="Subject"/>: email subject or push title.</item>
/// <item><see cref="Body"/>: plain text (email, SMS, push, WhatsApp session text).</item>
/// <item><see cref="TemplateName"/>: a provider-approved template (WhatsApp business messages), with
/// <see cref="TemplateLanguage"/> and positional <see cref="TemplateParameters"/>.</item>
/// <item><see cref="Data"/>: extra key/values for push (e.g. a deep link).</item>
/// <item><see cref="Reference"/>: the caller's id for this delivery, for logs and provider idempotency.</item>
/// <item><see cref="Attachment"/>: one file to attach (email only), for example a tax invoice PDF.</item>
/// </list>
/// </summary>
public sealed record OutgoingMessage(
    MessageChannel Channel,
    string To,
    string? Subject,
    string Body,
    string Reference,
    string? TemplateName = null,
    string? TemplateLanguage = null,
    IReadOnlyList<string>? TemplateParameters = null,
    IReadOnlyDictionary<string, string>? Data = null,
    MessageAttachment? Attachment = null);

/// <summary>A file sent with an email.</summary>
public sealed record MessageAttachment(string FileName, string ContentType, byte[] Content);

/// <summary>
/// The outcome of one send. <see cref="Retryable"/>: a later attempt may succeed
/// (throttling, timeouts, provider errors). <see cref="InvalidRecipient"/>: the
/// address will never work (e.g. an unregistered push token) and should be removed.
/// </summary>
public sealed record SendResult(bool Succeeded, string? ProviderMessageId, bool Retryable, bool InvalidRecipient, string? Error)
{
    public static SendResult Sent(string? providerMessageId) => new(true, providerMessageId, false, false, null);

    public static SendResult Transient(string error) => new(false, null, true, false, error);

    public static SendResult Permanent(string error, bool invalidRecipient = false) => new(false, null, false, invalidRecipient, error);
}

/// <summary>Sends messages of one channel through one provider. Implementations never throw for provider errors; they return a <see cref="SendResult"/>.</summary>
public interface IMessageSender
{
    MessageChannel Channel { get; }

    /// <summary>Provider name for logs and metrics (e.g. <c>Ses</c>, <c>Meta</c>).</summary>
    string Provider { get; }

    Task<SendResult> SendAsync(OutgoingMessage message, CancellationToken cancellationToken = default);
}

/// <summary>The configured sender of each channel.</summary>
public interface IMessageSenders
{
    /// <summary>The channel's sender, or null when the channel is turned off (<c>Provider = None</c>).</summary>
    IMessageSender? For(MessageChannel channel);

    /// <summary>Whether the channel has a sender.</summary>
    bool IsEnabled(MessageChannel channel);
}
