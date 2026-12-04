using Amazon.Runtime;
using Amazon.SimpleNotificationService;
using Amazon.SimpleNotificationService.Model;
using Dekovino.BuildingBlocks.Abstractions.Messaging;
using Microsoft.Extensions.Options;

namespace Dekovino.BuildingBlocks.Messaging.Providers;

/// <summary>Transactional SMS through Amazon SNS, with India DLT attributes when configured (<c>Messaging:Sms</c>).</summary>
internal sealed class SnsSmsSender(IAmazonSimpleNotificationService sns, IOptions<MessagingOptions> options) : IMessageSender
{
    private readonly SmsOptions _options = options.Value.Sms;

    public MessageChannel Channel => MessageChannel.Sms;

    public string Provider => MessagingProviders.Sns;

    public async Task<SendResult> SendAsync(OutgoingMessage message, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(message);
        var attributes = new Dictionary<string, MessageAttributeValue>
        {
            ["AWS.SNS.SMS.SMSType"] = Text("Transactional"),
        };
        Add(attributes, "AWS.SNS.SMS.SenderID", _options.SenderId);
        Add(attributes, "AWS.MM.SMS.EntityId", _options.DltEntityId);
        Add(attributes, "AWS.MM.SMS.TemplateId", _options.DltTemplateId);

        try
        {
            var response = await sns.PublishAsync(
                new PublishRequest { PhoneNumber = message.To, Message = message.Body, MessageAttributes = attributes },
                cancellationToken).ConfigureAwait(false);
            return SendResult.Sent(response.MessageId);
        }
        catch (InvalidParameterException ex)
        {
            return SendResult.Permanent(ex.Message, invalidRecipient: true);
        }
        catch (AmazonServiceException ex)
        {
            return AwsErrors.ToResult(ex);
        }
    }

    private static void Add(Dictionary<string, MessageAttributeValue> attributes, string name, string? value)
    {
        if (!string.IsNullOrWhiteSpace(value))
        {
            attributes[name] = Text(value);
        }
    }

    private static MessageAttributeValue Text(string value) => new() { DataType = "String", StringValue = value };
}
