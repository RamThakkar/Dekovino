using Dekovino.Notifications.Application.Delivery;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Dekovino.Notifications.Infrastructure.Delivery;

/// <summary>
/// Runs the <see cref="DeliveryDispatcher"/> in the background of its host
/// (<c>Notifications:Delivery:Enabled</c>): a round right after a delivery is queued in
/// this process, otherwise every <c>PollSeconds</c>; full batches are followed at once by
/// the next round. A failing round is logged and retried; it never stops the host.
/// </summary>
internal sealed partial class DeliveryBackgroundService(
    IServiceScopeFactory scopes,
    DeliverySignal signal,
    IOptions<DeliveryOptions> options,
    ILogger<DeliveryBackgroundService> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var settings = options.Value;
        if (!settings.Enabled)
        {
            LogDisabled(logger);
            return;
        }

        LogStarted(logger, settings.PollSeconds, settings.BatchSize);
        var poll = TimeSpan.FromSeconds(settings.PollSeconds);
        while (!stoppingToken.IsCancellationRequested)
        {
            var claimed = 0;
            try
            {
                using var scope = scopes.CreateScope();
                claimed = await scope.ServiceProvider.GetRequiredService<DeliveryDispatcher>().RunOnceAsync(stoppingToken).ConfigureAwait(false);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
#pragma warning disable CA1031 // A failed round (database blip) must not stop delivery; the next round retries.
            catch (Exception ex)
#pragma warning restore CA1031
            {
                LogRoundFailed(logger, ex);
            }

            if (claimed >= settings.BatchSize)
            {
                continue; // more may be due right now
            }

            try
            {
                await signal.WaitAsync(poll, stoppingToken).ConfigureAwait(false);
            }
            catch (OperationCanceledException)
            {
                break;
            }
        }
    }

    [LoggerMessage(Level = LogLevel.Information, Message = "Notification delivery is off in this host (Notifications:Delivery:Enabled=false).")]
    private static partial void LogDisabled(ILogger logger);

    [LoggerMessage(Level = LogLevel.Information, Message = "Notification delivery started: polling every {PollSeconds}s, {BatchSize} per round.")]
    private static partial void LogStarted(ILogger logger, int pollSeconds, int batchSize);

    [LoggerMessage(Level = LogLevel.Error, Message = "A notification delivery round failed; retrying at the next round.")]
    private static partial void LogRoundFailed(ILogger logger, Exception exception);
}
