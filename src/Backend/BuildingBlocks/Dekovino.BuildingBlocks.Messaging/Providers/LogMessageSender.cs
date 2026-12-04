using Dekovino.BuildingBlocks.Abstractions.Messaging;
using Microsoft.Extensions.Logging;

namespace Dekovino.BuildingBlocks.Messaging.Providers;

/// <summary>
/// "Sends" by logging: for development, and for a channel whose provider isn't chosen
/// yet. Logs only the channel, the reference, a masked address and the length, never
/// the content (it may hold personal data or one-time codes).
/// </summary>
internal sealed partial class LogMessageSender(MessageChannel channel, ILogger<LogMessageSender> logger) : IMessageSender
{
    public MessageChannel Channel => channel;

    public string Provider => MessagingProviders.Log;

    public Task<SendResult> SendAsync(OutgoingMessage message, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(message);
        if (logger.IsEnabled(LogLevel.Information))
        {
            LogWouldSend(logger, channel, message.Reference, Mask(message.To), message.TemplateName, message.Body.Length);
        }

        return Task.FromResult(SendResult.Sent($"log-{message.Reference}"));
    }

    /// <summary><c>pr***@example.com</c>, <c>+9198******10</c>, <c>Expo***]</c>.</summary>
    internal static string Mask(string address)
    {
        if (string.IsNullOrEmpty(address))
        {
            return string.Empty;
        }

        var at = address.IndexOf('@', StringComparison.Ordinal);
        if (at > 0)
        {
            return string.Concat(address.AsSpan(0, Math.Min(2, at)), "***", address.AsSpan(at));
        }

        return address.Length <= 6
            ? new string('*', address.Length)
            : string.Concat(address.AsSpan(0, 4), new string('*', address.Length - 6), address.AsSpan(address.Length - 2));
    }

    [LoggerMessage(Level = LogLevel.Information,
        Message = "{Channel} message {Reference} to {To} (template {Template}, {Length} characters) logged instead of sent.")]
    private static partial void LogWouldSend(ILogger logger, MessageChannel channel, string reference, string to, string? template, int length);
}
