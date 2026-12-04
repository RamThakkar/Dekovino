using System.ComponentModel.DataAnnotations;

namespace Dekovino.BuildingBlocks.Messaging;

/// <summary>Provider names accepted in <c>Messaging:&lt;Channel&gt;:Provider</c>.</summary>
public static class MessagingProviders
{
    /// <summary>The channel is off: nothing is sent and deliveries are not queued.</summary>
    public const string None = "None";

    /// <summary>Logs that a message would be sent (channel, reference, length; never the content or address).</summary>
    public const string Log = "Log";

    /// <summary>Email through Amazon SES (v2 API).</summary>
    public const string Ses = "Ses";

    /// <summary>SMS through Amazon SNS.</summary>
    public const string Sns = "Sns";

    /// <summary>WhatsApp through the Meta WhatsApp Business Cloud API.</summary>
    public const string Meta = "Meta";

    /// <summary>Push notifications through the Expo push service (the React Native/Expo apps).</summary>
    public const string Expo = "Expo";
}

/// <summary>Messaging settings, bound from <c>Messaging</c>. Secrets (tokens) come from the secret store, never from files.</summary>
public sealed class MessagingOptions
{
    public const string SectionName = "Messaging";

    public EmailOptions Email { get; set; } = new();

    public SmsOptions Sms { get; set; } = new();

    public WhatsAppOptions WhatsApp { get; set; } = new();

    public PushOptions Push { get; set; } = new();

    /// <summary>Longest wait for one provider call before it counts as a (retryable) failure.</summary>
    [Range(1, 120)]
    public int TimeoutSeconds { get; set; } = 15;

    public QueueOptions Queue { get; set; } = new();
}

/// <summary>
/// The in-memory send queue (<see cref="IMessageQueue"/>) for short-lived messages that must not
/// be stored, such as one-time codes. Durable notices use the Notifications outbox instead.
/// </summary>
public sealed class QueueOptions
{
    /// <summary>Most messages waiting at once; further messages are refused.</summary>
    [Range(1, 100_000)]
    public int Capacity { get; set; } = 1000;

    /// <summary>Attempts per message when the provider reports a retryable failure.</summary>
    [Range(1, 10)]
    public int MaxAttempts { get; set; } = 3;

    /// <summary>Wait before the first retry; doubles for each further attempt.</summary>
    [Range(1, 60)]
    public int RetryDelaySeconds { get; set; } = 2;
}

public sealed class EmailOptions
{
    /// <summary><c>None</c>, <c>Log</c> or <c>Ses</c>.</summary>
    public string Provider { get; set; } = MessagingProviders.Log;

    /// <summary>Sender address (a verified SES identity), e.g. <c>no-reply@dekovino.com</c>.</summary>
    public string FromAddress { get; set; } = string.Empty;

    /// <summary>Display name shown with <see cref="FromAddress"/>.</summary>
    public string FromName { get; set; } = string.Empty;

    /// <summary>SES configuration set for bounce/complaint tracking (optional).</summary>
    public string? ConfigurationSetName { get; set; }
}

public sealed class SmsOptions
{
    /// <summary><c>None</c>, <c>Log</c> or <c>Sns</c>.</summary>
    public string Provider { get; set; } = MessagingProviders.Log;

    /// <summary>Sender ID shown on the handset (where the country allows it).</summary>
    public string? SenderId { get; set; }

    /// <summary>India DLT: the registered principal entity ID (required for SMS to Indian numbers).</summary>
    public string? DltEntityId { get; set; }

    /// <summary>India DLT: the registered template ID of the message.</summary>
    public string? DltTemplateId { get; set; }
}

public sealed class WhatsAppOptions
{
    /// <summary><c>None</c>, <c>Log</c> or <c>Meta</c>.</summary>
    public string Provider { get; set; } = MessagingProviders.Log;

    /// <summary>Meta Graph API base, including the version, e.g. <c>https://graph.facebook.com/v21.0</c>.</summary>
    public string BaseUrl { get; set; } = "https://graph.facebook.com/v21.0";

    /// <summary>The WhatsApp Business phone number ID that sends the messages.</summary>
    public string PhoneNumberId { get; set; } = string.Empty;

    /// <summary>System-user access token (secret store).</summary>
    public string AccessToken { get; set; } = string.Empty;

    /// <summary>Template language when a message doesn't name one, e.g. <c>en</c>.</summary>
    public string DefaultLanguage { get; set; } = "en";
}

public sealed class PushOptions
{
    /// <summary><c>None</c>, <c>Log</c> or <c>Expo</c>.</summary>
    public string Provider { get; set; } = MessagingProviders.Log;

    /// <summary>Expo push endpoint.</summary>
    public string BaseUrl { get; set; } = "https://exp.host/--/api/v2/push/send";

    /// <summary>Expo access token when "enhanced push security" is on (secret store; optional).</summary>
    public string? AccessToken { get; set; }
}
