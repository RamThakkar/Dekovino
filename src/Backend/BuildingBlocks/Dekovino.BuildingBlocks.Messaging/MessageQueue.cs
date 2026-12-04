using System.Threading.Channels;
using Dekovino.BuildingBlocks.Abstractions.Messaging;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Dekovino.BuildingBlocks.Messaging;

/// <summary>
/// Sends a message in the background so the request doesn't wait for the provider. Kept in
/// memory only (nothing is stored), so it suits short-lived messages such as one-time codes;
/// a message still queued when the process stops is lost and the user asks again.
/// </summary>
public interface IMessageQueue
{
    /// <summary>Queues the message; false when the queue is full.</summary>
    bool TryEnqueue(OutgoingMessage message);
}

/// <summary>A bounded channel read by <see cref="QueuedMessageService"/>.</summary>
internal sealed class MessageQueue : IMessageQueue
{
    public MessageQueue(IOptions<MessagingOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        Channel = System.Threading.Channels.Channel.CreateBounded<OutgoingMessage>(
            new BoundedChannelOptions(options.Value.Queue.Capacity) { FullMode = BoundedChannelFullMode.DropWrite, SingleReader = true });
    }

    public Channel<OutgoingMessage> Channel { get; }

    public bool TryEnqueue(OutgoingMessage message)
    {
        ArgumentNullException.ThrowIfNull(message);
        return Channel.Writer.TryWrite(message);
    }
}

/// <summary>Sends queued messages through the channel's sender, retrying retryable failures.</summary>
internal sealed partial class QueuedMessageService(
    MessageQueue queue, IMessageSenders senders, IOptions<MessagingOptions> options, ILogger<QueuedMessageService> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var settings = options.Value.Queue;
        await foreach (var message in queue.Channel.Reader.ReadAllAsync(stoppingToken).ConfigureAwait(false))
        {
            var sender = senders.For(message.Channel);
            if (sender is null)
            {
                LogChannelOff(logger, message.Channel, message.Reference);
                continue;
            }

            for (var attempt = 1; ; attempt++)
            {
                SendResult result;
                try
                {
                    result = await sender.SendAsync(message, stoppingToken).ConfigureAwait(false);
                }
                catch (Exception ex) when (ex is not OperationCanceledException)
                {
                    result = SendResult.Transient(ex.GetType().Name);
                }

                if (result.Succeeded)
                {
                    break;
                }

                if (!result.Retryable || attempt >= settings.MaxAttempts)
                {
                    LogFailed(logger, message.Channel, message.Reference, attempt, result.Error);
                    break;
                }

                await Task.Delay(TimeSpan.FromSeconds(settings.RetryDelaySeconds * (1 << (attempt - 1))), stoppingToken).ConfigureAwait(false);
            }
        }
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "{Channel} is turned off; queued message {Reference} was dropped.")]
    private static partial void LogChannelOff(ILogger logger, MessageChannel channel, string reference);

    [LoggerMessage(Level = LogLevel.Warning, Message = "{Channel} message {Reference} was not sent after {Attempts} attempt(s): {Error}")]
    private static partial void LogFailed(ILogger logger, MessageChannel channel, string reference, int attempts, string? error);
}
