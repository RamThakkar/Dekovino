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

    /// <summary>Email over SMTP (for example Gmail or Google Workspace).</summary>
    public const string Smtp = "Smtp";

    /// <summary>SMS through MSG91 (India, DLT flow templates); also WhatsApp through MSG91's WhatsApp API.</summary>
    public const string Msg91 = "Msg91";

    /// <summary>SMS through Gupshup Enterprise (India, DLT templates).</summary>
    public const string Gupshup = "Gupshup";

    /// <summary>
    /// Email written to text files in a folder instead of being sent, for local runs and automated tests (so a
    /// reset link can be read without a mailbox). Refused at start-up unless <c>Messaging:Email:File:Allow</c> is true.
    /// </summary>
    public const string File = "File";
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
    /// <summary><c>None</c>, <c>Log</c>, <c>Ses</c> or <c>Smtp</c>.</summary>
    public string Provider { get; set; } = MessagingProviders.Log;

    /// <summary>Sender address (a verified SES identity, or the SMTP account), e.g. <c>no-reply@dekovino.com</c>.</summary>
    public string FromAddress { get; set; } = string.Empty;

    /// <summary>Display name shown with <see cref="FromAddress"/>.</summary>
    public string FromName { get; set; } = string.Empty;

    /// <summary>SES configuration set for bounce/complaint tracking (optional).</summary>
    public string? ConfigurationSetName { get; set; }

    /// <summary>The <c>Smtp</c> provider's server and sign-in.</summary>
    public SmtpOptions Smtp { get; set; } = new();

    /// <summary>The <c>File</c> provider (development and tests only).</summary>
    public FileEmailOptions File { get; set; } = new();
}

/// <summary>Settings of the <c>File</c> email provider. Never switch it on in a live environment.</summary>
public sealed class FileEmailOptions
{
    /// <summary>Must be true for the <c>File</c> provider to start; a guard against switching it on by accident.</summary>
    public bool Allow { get; set; }

    /// <summary>Where each email is written, one text file per message.</summary>
    public string Folder { get; set; } = "artifacts/outbox";
}

/// <summary>SMTP settings. Gmail: host smtp.gmail.com, port 587, the account and a Google app password.</summary>
public sealed class SmtpOptions
{
    public string Host { get; set; } = "smtp.gmail.com";

    /// <summary>587 with STARTTLS (TLS is always on).</summary>
    public int Port { get; set; } = 587;

    public string UserName { get; set; } = string.Empty;

    /// <summary>For Gmail an app password (16 letters), never the account password. From the secret store.</summary>
    public string Password { get; set; } = string.Empty;
}

public sealed class SmsOptions
{
    /// <summary><c>None</c>, <c>Log</c>, <c>Sns</c>, <c>Msg91</c> or <c>Gupshup</c>.</summary>
    public string Provider { get; set; } = MessagingProviders.Log;

    /// <summary>Sender ID shown on the handset (where the country allows it).</summary>
    public string? SenderId { get; set; }

    /// <summary>India DLT: the registered principal entity ID (required for SMS to Indian numbers).</summary>
    public string? DltEntityId { get; set; }

    /// <summary>India DLT: the registered template ID of the message.</summary>
    public string? DltTemplateId { get; set; }

    /// <summary>The <c>Msg91</c> provider's account.</summary>
    public Msg91Options Msg91 { get; set; } = new();

    /// <summary>The <c>Gupshup</c> provider's account.</summary>
    public GupshupOptions Gupshup { get; set; } = new();
}

/// <summary>MSG91 Flow API. A message's template name (or <see cref="FlowId"/>) names the approved flow.</summary>
public sealed class Msg91Options
{
    public string BaseUrl { get; set; } = "https://control.msg91.com/api/v5/flow";

    /// <summary>The account's auth key. From the secret store.</summary>
    public string AuthKey { get; set; } = string.Empty;

    /// <summary>The flow (DLT-approved template) used when a message names none.</summary>
    public string FlowId { get; set; } = string.Empty;

    /// <summary>
    /// Flow id of each template by the template's name in the app (for example <c>order_confirmed</c>);
    /// a template name not listed here is taken as the flow id itself.
    /// </summary>
    public Dictionary<string, string> Flows { get; set; } = new(StringComparer.OrdinalIgnoreCase);
}

/// <summary>Gupshup Enterprise SMS gateway (HTTP API v1.1).</summary>
public sealed class GupshupOptions
{
    public string BaseUrl { get; set; } = "https://enterprise.smsgupshup.com/GatewayAPI/rest";

    public string UserId { get; set; } = string.Empty;

    /// <summary>The account password. From the secret store.</summary>
    public string Password { get; set; } = string.Empty;
}

public sealed class WhatsAppOptions
{
    /// <summary><c>None</c>, <c>Log</c>, <c>Meta</c> (WhatsApp Cloud API) or <c>Msg91</c>.</summary>
    public string Provider { get; set; } = MessagingProviders.Log;

    /// <summary>MSG91's WhatsApp API, when <see cref="Provider"/> is <c>Msg91</c>.</summary>
    public Msg91WhatsAppOptions Msg91 { get; set; } = new();

    /// <summary>Meta Graph API base, including the version, e.g. <c>https://graph.facebook.com/v21.0</c>.</summary>
    public string BaseUrl { get; set; } = "https://graph.facebook.com/v21.0";

    /// <summary>The WhatsApp Business phone number ID that sends the messages.</summary>
    public string PhoneNumberId { get; set; } = string.Empty;

    /// <summary>System-user access token (secret store).</summary>
    public string AccessToken { get; set; } = string.Empty;

    /// <summary>Template language when a message doesn't name one, e.g. <c>en</c>.</summary>
    public string DefaultLanguage { get; set; } = "en";
}

/// <summary>MSG91 WhatsApp (template messages from the integrated business number).</summary>
public sealed class Msg91WhatsAppOptions
{
    public string BaseUrl { get; set; } = "https://control.msg91.com/api/v5/whatsapp/whatsapp-outbound-message/bulk/";

    /// <summary>The MSG91 auth key (secret store). Usually the same key as SMS.</summary>
    public string AuthKey { get; set; } = string.Empty;

    /// <summary>The WhatsApp business number connected in MSG91, digits with the country code (91...).</summary>
    public string IntegratedNumber { get; set; } = string.Empty;

    /// <summary>The template namespace shown in MSG91 for the approved templates.</summary>
    public string Namespace { get; set; } = string.Empty;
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
