using System.Diagnostics;
using System.Diagnostics.Metrics;
using Dekovino.BuildingBlocks.Abstractions.Messaging;

namespace Dekovino.BuildingBlocks.Messaging;

/// <summary>
/// Traces and metrics of every send, tagged by channel, provider and outcome:
/// <c>dekovino.messaging.sent</c> and <c>dekovino.messaging.failed</c> counters and a
/// <c>dekovino.messaging.duration</c> histogram (ms). Exported by the platform
/// observability setup (sources and meters named <c>Dekovino.*</c>).
/// </summary>
public static class MessagingTelemetry
{
    public const string Name = "Dekovino.Messaging";

    public static readonly ActivitySource Source = new(Name);

    private static readonly Meter Meter = new(Name);
    private static readonly Counter<long> Sent = Meter.CreateCounter<long>("dekovino.messaging.sent");
    private static readonly Counter<long> Failed = Meter.CreateCounter<long>("dekovino.messaging.failed");
    private static readonly Histogram<double> Duration = Meter.CreateHistogram<double>("dekovino.messaging.duration", "ms");

    /// <summary>Sends through <paramref name="sender"/> inside a span, records metrics, and turns unexpected exceptions into retryable failures.</summary>
    public static async Task<SendResult> SendAsync(IMessageSender sender, OutgoingMessage message, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(sender);
        ArgumentNullException.ThrowIfNull(message);

        using var activity = Source.StartActivity($"{sender.Channel} send", ActivityKind.Client);
        activity?.SetTag("messaging.channel", sender.Channel.ToString());
        activity?.SetTag("messaging.provider", sender.Provider);
        activity?.SetTag("messaging.reference", message.Reference);

        var started = Stopwatch.GetTimestamp();
        SendResult result;
        try
        {
            result = await sender.SendAsync(message, cancellationToken).ConfigureAwait(false);
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            result = SendResult.Transient("The provider did not answer in time.");
        }
#pragma warning disable CA1031 // A provider bug must not stop the dispatcher; the delivery is retried.
        catch (Exception ex) when (ex is not OperationCanceledException)
#pragma warning restore CA1031
        {
            result = SendResult.Transient($"{ex.GetType().Name}: {ex.Message}");
        }

        var tags = new TagList
        {
            { "channel", sender.Channel.ToString() },
            { "provider", sender.Provider },
        };
        Duration.Record(Stopwatch.GetElapsedTime(started).TotalMilliseconds, tags);
        if (result.Succeeded)
        {
            Sent.Add(1, tags);
        }
        else
        {
            tags.Add("retryable", result.Retryable);
            Failed.Add(1, tags);
            activity?.SetStatus(ActivityStatusCode.Error, result.Error);
        }

        return result;
    }
}
