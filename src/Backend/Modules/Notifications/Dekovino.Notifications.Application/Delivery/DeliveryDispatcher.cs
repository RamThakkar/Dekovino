using System.Text.Json;
using Dekovino.BuildingBlocks.Abstractions.Messaging;
using Dekovino.BuildingBlocks.Abstractions.Storage;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.BuildingBlocks.Messaging;
using Dekovino.Notifications.Domain;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Dekovino.Notifications.Application.Delivery;

/// <summary>
/// Wakes the dispatcher as soon as this process queues a delivery, so messages go out
/// within milliseconds instead of at the next poll. Other processes are reached by polling.
/// </summary>
public sealed class DeliverySignal : IDisposable
{
    private readonly SemaphoreSlim _signal = new(0, 1);

    public void Notify()
    {
        // At most one pending wake-up: repeated notifications collapse into one round.
        if (_signal.CurrentCount == 0)
        {
            try
            {
                _signal.Release();
            }
            catch (SemaphoreFullException)
            {
                // Another thread released it first; one wake-up is enough.
            }
        }
    }

    /// <summary>Waits for a notification or the timeout; returns false on timeout.</summary>
    public Task<bool> WaitAsync(TimeSpan timeout, CancellationToken cancellationToken) => _signal.WaitAsync(timeout, cancellationToken);

    public void Dispose() => _signal.Dispose();
}

/// <summary>The outbox storage operations the dispatcher needs (claims are leased, so instances don't collide).</summary>
public interface IDeliveryQueue
{
    /// <summary>Reserves up to <paramref name="batchSize"/> due deliveries (counting the attempt) and returns them.</summary>
    Task<IReadOnlyList<NoticeDelivery>> ClaimAsync(int batchSize, TimeSpan lease, CancellationToken cancellationToken = default);

    Task MarkSentAsync(NoticeDelivery delivery, string provider, string? providerMessageId, CancellationToken cancellationToken = default);

    Task MarkRetryAsync(NoticeDelivery delivery, string? provider, string error, DateTimeOffset nextAttemptAtUtc, CancellationToken cancellationToken = default);

    Task MarkFailedAsync(NoticeDelivery delivery, string? provider, string error, CancellationToken cancellationToken = default);

    /// <summary>Forgets a push token the provider reported as no longer registered.</summary>
    Task RemovePushTokenAsync(string token, CancellationToken cancellationToken = default);
}

/// <summary>
/// Sends due deliveries through the configured senders: success marks them Sent; a
/// retryable failure schedules another attempt with exponential backoff and jitter; a
/// permanent failure, or the last attempt, marks them Failed (kept as a dead letter).
/// At-least-once: a crash after sending but before marking may send a message twice.
/// </summary>
public sealed partial class DeliveryDispatcher
{
    private readonly IDeliveryQueue _queue;
    private readonly IMessageSenders _senders;
    private readonly IClock _clock;
    private readonly DeliveryOptions _options;
    private readonly ILogger<DeliveryDispatcher> _logger;
    private readonly EmailHtml _html;
    private readonly IFileStorageService? _storage;

    public DeliveryDispatcher(
        IDeliveryQueue queue, IMessageSenders senders, IClock clock, IOptions<DeliveryOptions> options, ILogger<DeliveryDispatcher> logger,
        EmailHtml html, IFileStorageService? storage = null)
    {
        ArgumentNullException.ThrowIfNull(options);
        _html = html;
        _storage = storage;
        _queue = queue;
        _senders = senders;
        _clock = clock;
        _options = options.Value;
        _logger = logger;
    }

    /// <summary>One round: claims a batch and sends it. Returns how many were claimed.</summary>
    public async Task<int> RunOnceAsync(CancellationToken cancellationToken = default)
    {
        var batch = await _queue.ClaimAsync(_options.BatchSize, TimeSpan.FromSeconds(_options.LeaseSeconds), cancellationToken).ConfigureAwait(false);
        foreach (var delivery in batch)
        {
            await SendAsync(delivery, cancellationToken).ConfigureAwait(false);
        }

        return batch.Count;
    }

    private async Task SendAsync(NoticeDelivery delivery, CancellationToken cancellationToken)
    {
        var sender = _senders.For(delivery.Channel);
        if (sender is null)
        {
            await _queue.MarkFailedAsync(delivery, null, $"The {delivery.Channel} channel is turned off.", cancellationToken).ConfigureAwait(false);
            LogFailed(_logger, delivery.Id, delivery.Channel, delivery.Attempts, "channel off");
            return;
        }

        var result = await MessagingTelemetry.SendAsync(sender, await ToMessageAsync(delivery, cancellationToken).ConfigureAwait(false), cancellationToken).ConfigureAwait(false);
        if (result.Succeeded)
        {
            await _queue.MarkSentAsync(delivery, sender.Provider, result.ProviderMessageId, cancellationToken).ConfigureAwait(false);
            LogSent(_logger, delivery.Id, delivery.Channel, sender.Provider, delivery.Attempts);
            return;
        }

        var error = NoticeDelivery.Clip(result.Error ?? "Unknown error.", NoticeDelivery.ErrorMaxLength);
        if (result.InvalidRecipient && delivery.Channel == MessageChannel.Push)
        {
            await _queue.RemovePushTokenAsync(delivery.Address, cancellationToken).ConfigureAwait(false);
        }

        if (result.Retryable && delivery.Attempts < _options.MaxAttempts)
        {
            var next = _clock.UtcNow + Backoff(delivery.Attempts);
            await _queue.MarkRetryAsync(delivery, sender.Provider, error, next, cancellationToken).ConfigureAwait(false);
            LogRetry(_logger, delivery.Id, delivery.Channel, sender.Provider, delivery.Attempts, next, error);
        }
        else
        {
            await _queue.MarkFailedAsync(delivery, sender.Provider, error, cancellationToken).ConfigureAwait(false);
            LogFailed(_logger, delivery.Id, delivery.Channel, delivery.Attempts, error);
        }
    }

    /// <summary>base × 2^(attempt−1), capped, plus up to 20% jitter so retries don't arrive together.</summary>
    private TimeSpan Backoff(int attempt)
    {
        var seconds = Math.Min(_options.RetryMaxSeconds, _options.RetryBaseSeconds * Math.Pow(2, Math.Max(0, attempt - 1)));
#pragma warning disable CA5394 // Jitter, not security.
        return TimeSpan.FromSeconds(seconds * (1 + (Random.Shared.NextDouble() * 0.2)));
#pragma warning restore CA5394
    }

    /// <summary>
    /// The file an email carries (a tax invoice PDF), read from storage now. If it can't be read the email still goes
    /// without it: the message matters more than the copy, and the customer can download the file from the app.
    /// </summary>
    private async Task<MessageAttachment?> AttachmentAsync(NoticeDelivery d, CancellationToken cancellationToken)
    {
        if (d.Channel != MessageChannel.Email || d.Data is null || _storage is null)
        {
            return null;
        }

        try
        {
            var data = JsonSerializer.Deserialize<Dictionary<string, string>>(d.Data);
            if (data is null || !data.TryGetValue(DeliveryPlanner.AttachmentKeyField, out var key) || string.IsNullOrWhiteSpace(key))
            {
                return null;
            }

            var name = data.TryGetValue(DeliveryPlanner.AttachmentNameField, out var file) && !string.IsNullOrWhiteSpace(file) ? file : "attachment.pdf";
            var stream = await _storage.OpenReadAsync(key, cancellationToken).ConfigureAwait(false);
            await using (stream.ConfigureAwait(false))
            {
                using var copy = new MemoryStream();
                await stream.CopyToAsync(copy, cancellationToken).ConfigureAwait(false);
                return new MessageAttachment(name, name.EndsWith(".pdf", StringComparison.OrdinalIgnoreCase) ? "application/pdf" : "application/octet-stream", copy.ToArray());
            }
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            LogAttachmentMissing(_logger, ex, d.Id);
            return null;
        }
    }

    private async Task<OutgoingMessage> ToMessageAsync(NoticeDelivery d, CancellationToken cancellationToken)
    {
        var message = ToMessage(d);
        return message.Channel == MessageChannel.Email && await AttachmentAsync(d, cancellationToken).ConfigureAwait(false) is { } file
            ? message with { Attachment = file }
            : message;
    }

    private OutgoingMessage ToMessage(NoticeDelivery d)
    {
        var parameters = d.TemplateParameters is null ? null : JsonSerializer.Deserialize<List<string>>(d.TemplateParameters);
        if (d.Channel == MessageChannel.Email && d.TemplateName is { } name && name.StartsWith(EmailHtml.Prefix, StringComparison.Ordinal))
        {
            // An HTML email: the page is filled in now; if its template is gone or its values are unreadable, the plain text still goes.
            var page = parameters is { Count: 5 }
                ? _html.Render(name[EmailHtml.Prefix.Length..], new EmailParts(parameters[0], parameters[1], parameters[2], parameters[3], parameters[4]))
                : null;
            return new OutgoingMessage(d.Channel, d.Address, d.Subject, page ?? d.Body, d.Id.ToString());
        }

        return new OutgoingMessage(
            d.Channel,
            d.Address,
            d.Subject,
            d.Body,
            d.Id.ToString(),
            d.TemplateName,
            d.TemplateLanguage,
            parameters,
            d.Data is null ? null : JsonSerializer.Deserialize<Dictionary<string, string>>(d.Data));
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "Delivery {DeliveryId}: its attachment could not be read; the email is sent without it.")]
    private static partial void LogAttachmentMissing(ILogger logger, Exception exception, Guid deliveryId);

    [LoggerMessage(Level = LogLevel.Information, Message = "Delivery {DeliveryId} sent by {Channel} through {Provider} (attempt {Attempt}).")]
    private static partial void LogSent(ILogger logger, Guid deliveryId, MessageChannel channel, string provider, int attempt);

    [LoggerMessage(Level = LogLevel.Warning,
        Message = "Delivery {DeliveryId} by {Channel} through {Provider} failed on attempt {Attempt}; retrying at {NextAttemptAtUtc}: {Error}")]
    private static partial void LogRetry(
        ILogger logger, Guid deliveryId, MessageChannel channel, string provider, int attempt, DateTimeOffset nextAttemptAtUtc, string error);

    [LoggerMessage(Level = LogLevel.Error, Message = "Delivery {DeliveryId} by {Channel} failed for good after {Attempt} attempt(s): {Error}")]
    private static partial void LogFailed(ILogger logger, Guid deliveryId, MessageChannel channel, int attempt, string error);
}
