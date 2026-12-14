using Amazon.Runtime;
using Amazon.SimpleEmailV2;
using Amazon.SimpleEmailV2.Model;
using Dekovino.BuildingBlocks.Abstractions.Messaging;
using Microsoft.Extensions.Options;

namespace Dekovino.BuildingBlocks.Messaging.Providers;

/// <summary>Email through Amazon SES v2 (credentials from the task role; <c>Messaging:Email</c>).</summary>
internal sealed class SesEmailSender(IAmazonSimpleEmailServiceV2 ses, IOptions<MessagingOptions> options) : IMessageSender
{
    private readonly EmailOptions _options = options.Value.Email;

    public MessageChannel Channel => MessageChannel.Email;

    public string Provider => MessagingProviders.Ses;

    public async Task<SendResult> SendAsync(OutgoingMessage message, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(message);
        var from = string.IsNullOrWhiteSpace(_options.FromName) ? _options.FromAddress : $"\"{_options.FromName}\" <{_options.FromAddress}>";
        var request = new SendEmailRequest
        {
            FromEmailAddress = from,
            Destination = new Destination { ToAddresses = [message.To] },
            Content = message.Attachment is { } file
                ? new EmailContent { Raw = new RawMessage { Data = new MemoryStream(RawEmail.Build(from, message, file)) } }
                : new EmailContent
            {
                Simple = new Message
                {
                    Subject = new Content { Data = message.Subject ?? string.Empty, Charset = "UTF-8" },
                    Body = EmailBody.IsHtml(message.Body)
                        ? new Body
                        {
                            Html = new Content { Data = message.Body, Charset = "UTF-8" },
                            Text = new Content { Data = EmailBody.ToPlainText(message.Body), Charset = "UTF-8" },
                        }
                        : new Body { Text = new Content { Data = message.Body, Charset = "UTF-8" } },
                },
            },
            ConfigurationSetName = string.IsNullOrWhiteSpace(_options.ConfigurationSetName) ? null : _options.ConfigurationSetName,
        };

        try
        {
            var response = await ses.SendEmailAsync(request, cancellationToken).ConfigureAwait(false);
            return SendResult.Sent(response.MessageId);
        }
        catch (AmazonServiceException ex)
        {
            return AwsErrors.ToResult(ex);
        }
    }
}
