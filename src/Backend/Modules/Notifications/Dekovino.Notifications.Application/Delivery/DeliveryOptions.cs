using System.ComponentModel.DataAnnotations;

namespace Dekovino.Notifications.Application.Delivery;

/// <summary>
/// The delivery dispatcher, bound from <c>Notifications:Delivery</c>. It runs in the
/// Worker in AWS and in the API locally (<see cref="Enabled"/> per host).
/// </summary>
public sealed class DeliveryOptions
{
    public const string SectionName = "Notifications:Delivery";

    /// <summary>Run the dispatcher in this host.</summary>
    public bool Enabled { get; set; }

    /// <summary>How often to look for due deliveries when nothing new was queued in this process.</summary>
    [Range(1, 300)]
    public int PollSeconds { get; set; } = 5;

    /// <summary>Deliveries claimed per round.</summary>
    [Range(1, 500)]
    public int BatchSize { get; set; } = 20;

    /// <summary>Attempts before a delivery is marked Failed (dead letter).</summary>
    [Range(1, 50)]
    public int MaxAttempts { get; set; } = 6;

    /// <summary>How long a claimed delivery stays reserved; a crashed instance's claims expire after this.</summary>
    [Range(10, 3600)]
    public int LeaseSeconds { get; set; } = 120;

    /// <summary>First retry delay; doubled per attempt (with jitter) up to <see cref="RetryMaxSeconds"/>.</summary>
    [Range(1, 3600)]
    public int RetryBaseSeconds { get; set; } = 30;

    [Range(1, 86400)]
    public int RetryMaxSeconds { get; set; } = 3600;
}

/// <summary>
/// The messages a request kind sends (<c>Notifications:RequestKinds[].Channels</c>). Each
/// text may use <c>{label}</c>, <c>{subject}</c>, <c>{recipient}</c> and <c>{note}</c>. A
/// channel without a template is not used for the kind.
/// </summary>
public sealed class ChannelTemplates
{
    public EmailTemplate? Email { get; set; }

    public TextTemplate? Sms { get; set; }

    public WhatsAppTemplate? WhatsApp { get; set; }

    public PushTemplate? Push { get; set; }
}

public sealed class EmailTemplate
{
    public string Subject { get; set; } = "{label}: {subject}";

    /// <summary>The plain-text message: what the Admin screen shows, and the fallback when there is no HTML.</summary>
    public string Body { get; set; } = string.Empty;

    /// <summary>Name of the HTML email (the file in <c>Delivery/EmailTemplates</c>); empty sends the plain text only.</summary>
    public string? Html { get; set; }
}

public sealed class TextTemplate
{
    public string Body { get; set; } = string.Empty;

    /// <summary>
    /// India DLT: the name of the registered SMS template (the provider maps it to its flow id,
    /// e.g. <c>Messaging:Sms:Msg91:Flows</c>). Empty uses the provider's default template with the whole text.
    /// </summary>
    public string? Template { get; set; }

    /// <summary>The values of the template's variables, in order (same placeholders as the body).</summary>
    public List<string> Parameters { get; set; } = [];
}

/// <summary>A Meta-approved template: its name, language and the values of its body parameters, in order.</summary>
public sealed class WhatsAppTemplate
{
    public string Template { get; set; } = string.Empty;

    public string? Language { get; set; }

    public List<string> Parameters { get; set; } = [];

    /// <summary>Plain-text fallback, logged and used where templates don't apply.</summary>
    public string Body { get; set; } = string.Empty;
}

public sealed class PushTemplate
{
    public string Title { get; set; } = "{label}";

    public string Body { get; set; } = string.Empty;
}

/// <summary>Where Admin-bound notices go (<c>Notifications:AdminContact</c>), e.g. the operations mailbox.</summary>
public sealed class AdminContactOptions
{
    public string? Email { get; set; }

    public string? Mobile { get; set; }
}
