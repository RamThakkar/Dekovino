using System.Text.Json;
using Dekovino.BuildingBlocks.Abstractions.Messaging;
using Dekovino.BuildingBlocks.Abstractions.Persistence;
using Dekovino.BuildingBlocks.Abstractions.Specifications;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.BuildingBlocks.Messaging;
using Dekovino.Notifications.Contracts;
using Dekovino.Notifications.Domain;
using Dekovino.Partners.Contracts;

namespace Dekovino.Notifications.Application.Delivery;

/// <summary>The values a template can use.</summary>
public sealed record TemplateValues(string Label, string Subject, string Recipient, string Note)
{
    public string Render(string? template) =>
        (template ?? string.Empty)
            .Replace("{label}", Label, StringComparison.Ordinal)
            .Replace("{subject}", Subject, StringComparison.Ordinal)
            .Replace("{recipient}", Recipient, StringComparison.Ordinal)
            .Replace("{note}", Note, StringComparison.Ordinal)
            .Trim();
}

internal sealed class DevicesOfUserSpec : Specification<PushDevice, string>
{
    public DevicesOfUserSpec(Guid userId)
    {
        AddCriteria(d => d.UserId == userId);
        ApplySelector(d => d.Token);
        ApplyNoTracking();
    }
}

/// <summary>
/// Decides what a notice sends: finds the recipient's contact (given by the caller, or
/// looked up for Admin, clients and dealers) and renders one delivery per configured
/// channel that has an address and an enabled sender. Nothing is sent here.
/// </summary>
public sealed class DeliveryPlanner
{
    private readonly IReadRepository<PushDevice> _devices;
    private readonly IClientDirectory _clients;
    private readonly IDealerDirectory _dealers;
    private readonly IMessageSenders _senders;
    private readonly IClock _clock;
    private readonly AdminContactOptions _admin;
    private readonly EmailHtml _html;

    public DeliveryPlanner(
        IReadRepository<PushDevice> devices,
        IClientDirectory clients,
        IDealerDirectory dealers,
        IMessageSenders senders,
        IClock clock,
        Microsoft.Extensions.Options.IOptions<AdminContactOptions> admin,
        EmailHtml html)
    {
        ArgumentNullException.ThrowIfNull(admin);
        _html = html;
        _devices = devices;
        _clients = clients;
        _dealers = dealers;
        _senders = senders;
        _clock = clock;
        _admin = admin.Value;
    }

    public async Task<IReadOnlyList<NoticeDelivery>> PlanAsync(
        Notice notice, ChannelTemplates? channels, TemplateValues values, NoticeContact? contact, CancellationToken cancellationToken,
        NoticeAttachment? attachment = null)
    {
        ArgumentNullException.ThrowIfNull(notice);
        ArgumentNullException.ThrowIfNull(values);
        if (channels is null)
        {
            return [];
        }

        contact ??= await ResolveAsync(notice, cancellationToken).ConfigureAwait(false);
        if (contact is null)
        {
            return [];
        }

        // A notice that names no one greets the recipient by the name the directory has ("Hello Acme Interiors"), not by their role.
        if (string.IsNullOrWhiteSpace(notice.RecipientName) && !string.IsNullOrWhiteSpace(contact.Name))
        {
            values = values with { Recipient = contact.Name.Trim() };
        }

        var now = _clock.UtcNow;
        var deliveries = new List<NoticeDelivery>();

        void Add(MessageChannel channel, string? address, string? subject, string body, string? template = null, string? language = null,
            IReadOnlyList<string>? parameters = null, string? data = null)
        {
            if (!string.IsNullOrWhiteSpace(address) && _senders.IsEnabled(channel))
            {
                deliveries.Add(NoticeDelivery.Queue(notice.Id, channel, address, subject, body, template, language,
                    parameters is null ? null : JsonSerializer.Serialize(parameters), data, now));
            }
        }

        if (channels.Email is { } email)
        {
            var subject = values.Render(email.Subject);
            if (!string.IsNullOrWhiteSpace(email.Html) && _html.Exists(email.Html))
            {
                // The HTML page is made when it is sent (it is longer than a stored body): keep what it needs.
                var parts = new[] { values.Label, values.Subject, values.Recipient, values.Note, _html.Appearance.ActionUrlFor(notice.Recipient) };
                Add(MessageChannel.Email, contact.Email, subject, values.Render(email.Body), EmailHtml.Prefix + email.Html.Trim(), null,
                    parts, AttachmentData(attachment));
            }
            else
            {
                Add(MessageChannel.Email, contact.Email, subject, values.Render(email.Body), data: AttachmentData(attachment));
            }
        }

        if (channels.Sms is { } sms)
        {
            Add(MessageChannel.Sms, contact.Mobile, null, values.Render(sms.Body),
                string.IsNullOrWhiteSpace(sms.Template) ? null : sms.Template, null,
                sms.Parameters.Count == 0 ? null : sms.Parameters.Select(values.Render).ToList());
        }

        if (channels.WhatsApp is { } whatsApp)
        {
            Add(MessageChannel.WhatsApp, contact.Mobile, null, values.Render(whatsApp.Body),
                string.IsNullOrWhiteSpace(whatsApp.Template) ? null : whatsApp.Template, whatsApp.Language,
                whatsApp.Parameters.Select(values.Render).ToList());
        }

        if (channels.Push is { } push && contact.UserId is { } userId)
        {
            var data = Data(notice);
            foreach (var token in await _devices.ListAsync(new DevicesOfUserSpec(userId), cancellationToken).ConfigureAwait(false))
            {
                Add(MessageChannel.Push, token, values.Render(push.Title), values.Render(push.Body), data: data);
            }
        }

        return deliveries;
    }

    /// <summary>Admin from configuration; a client or dealer from the Partners directory.</summary>
    private async Task<NoticeContact?> ResolveAsync(Notice notice, CancellationToken cancellationToken)
    {
        switch (notice.Recipient)
        {
            case RecipientKind.Admin:
                return new NoticeContact(_admin.Email, _admin.Mobile);
            case RecipientKind.Client when notice.ClientId is { } clientId:
                var client = await _clients.FindAsync(clientId, cancellationToken).ConfigureAwait(false);
                return client is null ? null : new NoticeContact(client.Email, client.Mobile, Name: client.Name);
            case RecipientKind.Dealer when notice.RelatedType == "dealer" && notice.RelatedId is { } dealerId:
                var dealer = (await _dealers.FindManyAsync([dealerId], cancellationToken).ConfigureAwait(false)).FirstOrDefault();
                return dealer is null ? null : new NoticeContact(dealer.Email, dealer.Mobile, Name: dealer.Name);
            default:
                return null;
        }
    }

    /// <summary>The email's attachment, kept with the delivery (its file waits in storage until the email is sent).</summary>
    private static string? AttachmentData(NoticeAttachment? attachment) =>
        attachment is null
            ? null
            : JsonSerializer.Serialize(new Dictionary<string, string>
            {
                [AttachmentKeyField] = attachment.StorageKey,
                [AttachmentNameField] = attachment.FileName,
            });

    /// <summary>Delivery data fields that name an email's attachment.</summary>
    public const string AttachmentKeyField = "attachmentKey";

    public const string AttachmentNameField = "attachmentName";

    /// <summary>Push data: what the app needs to open the related record.</summary>
    private static string? Data(Notice notice) =>
        notice.RelatedType is null || notice.RelatedId is null
            ? null
            : JsonSerializer.Serialize(new Dictionary<string, string>
            {
                ["noticeId"] = notice.Id.ToString(),
                ["kind"] = notice.Kind,
                ["relatedType"] = notice.RelatedType,
                ["relatedId"] = notice.RelatedId.Value.ToString(),
            });
}
