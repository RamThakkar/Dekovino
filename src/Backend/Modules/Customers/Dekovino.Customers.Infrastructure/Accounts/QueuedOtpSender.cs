using System.Globalization;
using Dekovino.BuildingBlocks.Abstractions.Messaging;
using Dekovino.BuildingBlocks.Messaging;
using Dekovino.Customers.Application;
using Dekovino.Customers.Application.Auth;
using Microsoft.Extensions.Options;

namespace Dekovino.Customers.Infrastructure.Accounts;

/// <summary>
/// Sends sign-in codes through the in-memory message queue (never the notice log, which would
/// store the code): SMS with the configured text, or WhatsApp with the approved template.
/// </summary>
internal sealed class QueuedOtpSender(IMessageQueue queue, IOptions<CustomersOptions> options) : IOtpSender
{
    public bool TrySend(string mobile, string code, Guid challengeId)
    {
        var otp = options.Value.Otp;
        var body = otp.Message
            .Replace("{code}", code, StringComparison.Ordinal)
            .Replace("{minutes}", otp.ExpiryMinutes.ToString(CultureInfo.InvariantCulture), StringComparison.Ordinal);
        var whatsApp = otp.Channel == MessageChannel.WhatsApp && !string.IsNullOrWhiteSpace(otp.WhatsAppTemplate);
        return queue.TryEnqueue(new OutgoingMessage(
            otp.Channel, mobile, null, body, $"otp-{challengeId:N}",
            TemplateName: whatsApp ? otp.WhatsAppTemplate : null,
            TemplateParameters: whatsApp ? [code] : null));
    }
}
