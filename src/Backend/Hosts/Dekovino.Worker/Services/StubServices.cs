using Microsoft.Extensions.Logging;

namespace Dekovino.Worker.Services;

/// <summary>
/// Logging-only notification dispatcher. REPLACE with a real SES/SNS-backed
/// implementation when the notification domain is built. Intentionally does no
/// work so the job scaffold is runnable without external dependencies.
/// </summary>
public sealed class LoggingNotificationDispatcher : INotificationDispatcher
{
    private readonly ILogger<LoggingNotificationDispatcher> _logger;

    public LoggingNotificationDispatcher(ILogger<LoggingNotificationDispatcher> logger) =>
        _logger = logger;

    public Task<int> DispatchPendingAsync(CancellationToken cancellationToken = default)
    {
        _logger.LogDebug("Notification dispatch stub: no provider configured.");
        return Task.FromResult(0);
    }
}
