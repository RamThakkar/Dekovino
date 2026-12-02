using Dekovino.Worker.Services;
using Hangfire;
using Microsoft.Extensions.Logging;

namespace Dekovino.Worker.Jobs;

/// <summary>Sweeps and dispatches pending notifications.</summary>
[DisableConcurrentExecution(timeoutInSeconds: 120)]
[AutomaticRetry(Attempts = 3)]
public sealed class NotificationDispatchJob
{
    public const string JobId = "notifications-dispatch";

    private readonly INotificationDispatcher _dispatcher;
    private readonly ILogger<NotificationDispatchJob> _logger;

    public NotificationDispatchJob(
        INotificationDispatcher dispatcher,
        ILogger<NotificationDispatchJob> logger)
    {
        _dispatcher = dispatcher;
        _logger = logger;
    }

    public async Task ExecuteAsync(CancellationToken cancellationToken)
    {
        var sent = await _dispatcher.DispatchPendingAsync(cancellationToken).ConfigureAwait(false);
        if (sent > 0)
        {
            _logger.LogInformation("NotificationDispatchJob dispatched {Count} notifications.", sent);
        }
    }
}
