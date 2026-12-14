using System.Net;
using System.Net.Mail;
using System.Net.Sockets;
using Dekovino.BuildingBlocks.Abstractions.Messaging;
using Microsoft.Extensions.Options;

namespace Dekovino.BuildingBlocks.Messaging.Providers;

/// <summary>
/// Email over SMTP with STARTTLS, for example Gmail (smtp.gmail.com:587 with an app password).
/// Plain text, or HTML with a plain-text alternative when the body is an HTML document. Gmail limits sending (about 500 a day, 2,000 on
/// Workspace); move to SES for volume.
/// </summary>
internal sealed class SmtpEmailSender(IOptions<MessagingOptions> options) : IMessageSender
{
    public MessageChannel Channel => MessageChannel.Email;

    public string Provider => MessagingProviders.Smtp;

    public async Task<SendResult> SendAsync(OutgoingMessage message, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(message);
        var email = options.Value.Email;
        try
        {
            using var mail = new MailMessage
            {
                From = new MailAddress(email.FromAddress, string.IsNullOrWhiteSpace(email.FromName) ? null : email.FromName),
                Subject = message.Subject ?? string.Empty,
                Body = message.Body,
                IsBodyHtml = false,
            };
            if (EmailBody.IsHtml(message.Body))
            {
                // HTML with a plain-text alternative, so every mail app shows something readable.
                mail.Body = EmailBody.ToPlainText(message.Body);
                mail.AlternateViews.Add(AlternateView.CreateAlternateViewFromString(message.Body, System.Text.Encoding.UTF8, "text/html"));
            }

            if (message.Attachment is { } file)
            {
                mail.Attachments.Add(new Attachment(new MemoryStream(file.Content), file.FileName, file.ContentType));
            }

            mail.To.Add(new MailAddress(message.To));
            mail.Headers.Add("X-Dekovino-Reference", message.Reference);

            // SmtpClient is not thread-safe: one per message.
            using var client = new SmtpClient(email.Smtp.Host, email.Smtp.Port)
            {
                EnableSsl = true,
                DeliveryMethod = SmtpDeliveryMethod.Network,
                UseDefaultCredentials = false,
                Credentials = new NetworkCredential(email.Smtp.UserName, email.Smtp.Password),
            };
            await client.SendMailAsync(mail, cancellationToken).ConfigureAwait(false);
            return SendResult.Sent(null);
        }
        catch (FormatException ex)
        {
            return SendResult.Permanent($"Invalid email address: {ex.Message}", invalidRecipient: true);
        }
        catch (SmtpFailedRecipientException ex)
        {
            return SendResult.Permanent(HttpErrors.Truncate(ex.Message, 500), invalidRecipient: true);
        }
        catch (SmtpException ex) when (IsTransient(ex.StatusCode))
        {
            return SendResult.Transient(HttpErrors.Truncate(ex.Message, 500));
        }
        catch (SmtpException ex)
        {
            // Wrong sign-in, a blocked account, a rejected message: retrying won't help.
            return SendResult.Permanent(HttpErrors.Truncate(ex.Message, 500));
        }
        catch (Exception ex) when (ex is IOException or SocketException or TimeoutException)
        {
            return SendResult.Transient(HttpErrors.Truncate(ex.Message, 500));
        }
    }

    private static bool IsTransient(SmtpStatusCode code) => code is SmtpStatusCode.ServiceNotAvailable or SmtpStatusCode.MailboxBusy
        or SmtpStatusCode.LocalErrorInProcessing or SmtpStatusCode.InsufficientStorage or SmtpStatusCode.GeneralFailure;
}
