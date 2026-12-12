using System.Threading.Channels;

namespace Dekovino.Api.SystemStatus;

/// <summary>
/// Keeps a copy of the events an admin wants to see on the System health page: security events (failed sign-in 1002, lock-out 1003,
/// refresh-token reuse 1004) and warnings or errors reported by the browser apps. Everything else is ignored, and the log
/// itself is unchanged. Events go through a small in-memory queue to <see cref="SystemEventWriter"/>, so a request never waits for the database.
/// </summary>
public sealed class SystemEventQueue
{
    public Channel<PendingEvent> Channel { get; } = System.Threading.Channels.Channel.CreateBounded<PendingEvent>(
        new BoundedChannelOptions(500) { FullMode = BoundedChannelFullMode.DropOldest, SingleReader = true });
}

public sealed record PendingEvent(string Kind, string Severity, int? EventId, string Message, string? Source);

public sealed class SystemEventLoggerProvider : ILoggerProvider
{
    private readonly SystemEventQueue _queue;

    public SystemEventLoggerProvider(SystemEventQueue queue) => _queue = queue;

    public ILogger CreateLogger(string categoryName) => new Capture(categoryName, _queue);

    public void Dispose()
    {
    }

    private sealed class Capture : ILogger
    {
        private readonly string _category;
        private readonly SystemEventQueue _queue;

        public Capture(string category, SystemEventQueue queue)
        {
            _category = category;
            _queue = queue;
        }

        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;

        public bool IsEnabled(LogLevel logLevel) => logLevel >= LogLevel.Warning;

        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter)
        {
            ArgumentNullException.ThrowIfNull(formatter);
            if (logLevel < LogLevel.Warning)
            {
                return;
            }

            if (eventId.Id is 1002 or 1003 or 1004)
            {
                _queue.Channel.Writer.TryWrite(new PendingEvent("Security", logLevel.ToString(), eventId.Id, formatter(state, exception), null));
            }
            else if (string.Equals(_category, "ClientApp", StringComparison.Ordinal))
            {
                _queue.Channel.Writer.TryWrite(new PendingEvent("ClientError", logLevel.ToString(), null, formatter(state, exception), null));
            }
        }
    }
}

/// <summary>Saves the queued events, and removes events older than SystemEvents:RetentionDays (30 by default) once a day.</summary>
public sealed partial class SystemEventWriter : BackgroundService
{
    private readonly int _keepDays;
    private readonly SystemEventQueue _queue;
    private readonly SystemStatusData _data;
    private readonly ILogger<SystemEventWriter> _logger;

    public SystemEventWriter(SystemEventQueue queue, SystemStatusData data, IConfiguration configuration, ILogger<SystemEventWriter> logger)
    {
        _keepDays = Math.Clamp(configuration.GetValue("SystemEvents:RetentionDays", 30), 1, 3650);
        _queue = queue;
        _data = data;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if (!_data.HasPlatformDatabase)
        {
            return;
        }

        var lastPurge = DateTimeOffset.MinValue;
        try
        {
            while (await _queue.Channel.Reader.WaitToReadAsync(stoppingToken).ConfigureAwait(false))
            {
                while (_queue.Channel.Reader.TryRead(out var item))
                {
                    try
                    {
                        await _data.AddEventAsync(item.Kind, item.Severity, item.EventId, item.Message, item.Source, stoppingToken).ConfigureAwait(false);
                    }
                    catch (Exception exception) when (exception is Npgsql.NpgsqlException or InvalidOperationException)
                    {
                        // The page is a convenience; losing one event is better than a loop of failures. (Logged at Debug: not a captured level.)
                        SaveFailed(_logger, exception);
                    }
                }

                if (DateTimeOffset.UtcNow - lastPurge > TimeSpan.FromHours(24))
                {
                    lastPurge = DateTimeOffset.UtcNow;
                    try
                    {
                        await _data.PurgeAsync(_keepDays, stoppingToken).ConfigureAwait(false);
                    }
                    catch (Exception exception) when (exception is Npgsql.NpgsqlException or InvalidOperationException)
                    {
                        SaveFailed(_logger, exception);
                    }
                }
            }
        }
        catch (OperationCanceledException)
        {
            // Shutting down.
        }
    }

    [LoggerMessage(Level = LogLevel.Debug, Message = "A system event could not be saved.")]
    private static partial void SaveFailed(ILogger logger, Exception exception);
}
