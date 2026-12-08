using System.Globalization;
using Dekovino.BuildingBlocks.Abstractions.Messaging;
using Dekovino.BuildingBlocks.Messaging;
using Dekovino.Customers.Application;
using Dekovino.Customers.Application.Auth;
using Microsoft.Extensions.Options;

namespace Dekovino.Customers.Infrastructure.Accounts;

/// <summary>
/// Sends sign-in codes through the in-memory message queue (never the notice log, which would
/// store the code): SMS with the configured text and its DLT template (the code and the minutes
/// as the template's variables), or WhatsApp with the approved template.
/// </summary>
internal sealed class QueuedOtpSender(IMessageQueue queue, IOptions<CustomersOptions> options) : IOtpSender
{
    public bool TrySend(string mobile, string code, Guid challengeId)
    {
        var otp = options.Value.Otp;
        var minutes = otp.ExpiryMinutes.ToString(CultureInfo.InvariantCulture);
        var body = otp.Message
            .Replace("{code}", code, StringComparison.Ordinal)
            .Replace("{minutes}", minutes, StringComparison.Ordinal);
        var whatsApp = otp.Channel == MessageChannel.WhatsApp && !string.IsNullOrWhiteSpace(otp.WhatsAppTemplate);
        var sms = otp.Channel == MessageChannel.Sms;
        return queue.TryEnqueue(new OutgoingMessage(
            otp.Channel, mobile, null, body, $"otp-{challengeId:N}",
            TemplateName: whatsApp ? otp.WhatsAppTemplate : sms && !string.IsNullOrWhiteSpace(otp.SmsTemplate) ? otp.SmsTemplate : null,
            TemplateParameters: whatsApp ? [code] : sms ? [code, minutes] : null));
    }
}
