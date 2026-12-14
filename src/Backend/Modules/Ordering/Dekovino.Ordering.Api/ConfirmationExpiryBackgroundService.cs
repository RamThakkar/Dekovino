using Dekovino.Ordering.Application.Orders;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Dekovino.Ordering.Api;

/// <summary>
/// Hourly: confirmed orders the customer did not pay within <c>Ordering:ConfirmationValidityDays</c> go back to the
/// dealer or client to confirm again. A failed sweep is logged and tried again next hour; paying is also blocked
/// for a stale confirmation, so a late sweep never lets an old quote be paid.
/// </summary>
internal sealed partial class ConfirmationExpiryBackgroundService(IServiceScopeFactory scopes, ILogger<ConfirmationExpiryBackgroundService> logger) : BackgroundService
{
    private static readonly TimeSpan FirstRun = TimeSpan.FromMinutes(2);
    private static readonly TimeSpan Every = TimeSpan.FromHours(1);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        try
        {
            await Task.Delay(FirstRun, stoppingToken).ConfigureAwait(false);
            using var timer = new PeriodicTimer(Every);
            do
            {
                await SweepAsync(stoppingToken).ConfigureAwait(false);
            }
            while (await timer.WaitForNextTickAsync(stoppingToken).ConfigureAwait(false));
        }
        catch (OperationCanceledException)
        {
            // shutting down
        }
    }

    private async Task SweepAsync(CancellationToken cancellationToken)
    {
        try
        {
            using var scope = scopes.CreateScope();
            var expired = await scope.ServiceProvider.GetRequiredService<ConfirmationExpiryService>().ExpireAsync(cancellationToken).ConfigureAwait(false);
            if (expired > 0)
            {
                LogExpired(logger, expired);
            }
        }
        catch (OperationCanceledException)
        {
            throw;
        }
#pragma warning disable CA1031 // a failed sweep must not stop the service; it is tried again next hour
        catch (Exception exception)
#pragma warning restore CA1031
        {
            LogFailed(logger, exception);
        }
    }

    [LoggerMessage(Level = LogLevel.Information, Message = "{Count} unpaid confirmed orders were sent back for confirmation.")]
    private static partial void LogExpired(ILogger logger, int count);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Sending unpaid confirmed orders back for confirmation failed; trying again next hour.")]
    private static partial void LogFailed(ILogger logger, Exception exception);
}
