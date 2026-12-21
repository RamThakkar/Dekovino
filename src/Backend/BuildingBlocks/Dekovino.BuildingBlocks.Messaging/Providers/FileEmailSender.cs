using System.Globalization;
using System.Text;
using Dekovino.BuildingBlocks.Abstractions.Messaging;
using Microsoft.Extensions.Options;

namespace Dekovino.BuildingBlocks.Messaging.Providers;

/// <summary>
/// Writes each email to a text file (To, Subject, then the body as HTML or text) instead of sending it. For local runs and
/// automated tests only, so a reset link can be read without a mailbox; start-up refuses it unless it is switched on on purpose.
/// </summary>
internal sealed class FileEmailSender(IOptions<MessagingOptions> options) : IMessageSender
{
    public MessageChannel Channel => MessageChannel.Email;

    public string Provider => MessagingProviders.File;

    public async Task<SendResult> SendAsync(OutgoingMessage message, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(message);
        try
        {
            var folder = options.Value.Email.File.Folder;
            Directory.CreateDirectory(folder);
            var name = $"{DateTimeOffset.UtcNow.ToString("yyyyMMdd-HHmmssfff", CultureInfo.InvariantCulture)}-{Guid.NewGuid():N}.txt";
            var text = new StringBuilder()
                .Append("To: ").AppendLine(message.To)
                .Append("Subject: ").AppendLine(message.Subject ?? string.Empty)
                .Append("Reference: ").AppendLine(message.Reference)
                .AppendLine()
                .Append(message.Body)
                .ToString();
            await File.WriteAllTextAsync(Path.Combine(folder, name), text, Encoding.UTF8, cancellationToken).ConfigureAwait(false);
            return SendResult.Sent($"file-{name}");
        }
        catch (IOException ex)
        {
            return SendResult.Transient(ex.Message);
        }
    }
}
