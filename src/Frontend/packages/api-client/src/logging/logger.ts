/**
 * Frontend logging abstraction. One place that decides WHERE logs go, so the app
 * never calls console.* directly. In development it writes to the console; in
 * production it forwards to a remote sink (set a reporter) so client-side errors
 * are actually observable instead of lost in users' browsers.
 */

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LogEntry {
  level: LogLevel;
  message: string;
  /** Structured context (correlation id, trace id, component, etc.). */
  context?: Record<string, unknown>;
  /** Original error, if any. */
  error?: unknown;
  timestampUtc: string;
}

/** Destination for log entries (console, HTTP endpoint, Sentry, …). */
export type LogSink = (entry: LogEntry) => void;

export interface Logger {
  debug(message: string, context?: Record<string, unknown>): void;
  info(message: string, context?: Record<string, unknown>): void;
  warn(message: string, context?: Record<string, unknown>): void;
  error(message: string, error?: unknown, context?: Record<string, unknown>): void;
}

export interface LoggerOptions {
  /** Minimum level to emit. Default 'info'. */
  minLevel?: LogLevel;
  /** Where entries go. Default: console sink. */
  sink?: LogSink;
}

const LEVEL_ORDER: Record<LogLevel, number> = { debug: 0, info: 1, warn: 2, error: 3 };

/** Default sink: structured console output. */
export const consoleSink: LogSink = (entry) => {
  const payload = { ...entry.context, timestampUtc: entry.timestampUtc };
  switch (entry.level) {
    case 'debug':
      console.debug(entry.message, payload);
      break;
    case 'info':
      console.info(entry.message, payload);
      break;
    case 'warn':
      console.warn(entry.message, payload);
      break;
    case 'error':
      console.error(entry.message, entry.error ?? '', payload);
      break;
  }
};

/**
 * Forwards entries to a backend ingest endpoint via navigator.sendBeacon (so it
 * survives page unload). Use as (one of) the sinks in production. The backend
 * endpoint then relays to CloudWatch, keeping frontend errors centrally visible.
 */
export function createBeaconSink(ingestUrl: string): LogSink {
  return (entry) => {
    try {
      const blob = new Blob([JSON.stringify(entry)], { type: 'application/json' });
      navigator.sendBeacon(ingestUrl, blob);
    } catch {
      // Never let logging throw.
    }
  };
}

/** Combines multiple sinks (e.g. console + beacon). */
export function combineSinks(...sinks: LogSink[]): LogSink {
  return (entry) => {
    for (const sink of sinks) {
      try {
        sink(entry);
      } catch {
        // isolate sink failures
      }
    }
  };
}

export function createLogger(options: LoggerOptions = {}): Logger {
  const minLevel = options.minLevel ?? 'info';
  const sink = options.sink ?? consoleSink;

  const emit = (
    level: LogLevel,
    message: string,
    error?: unknown,
    context?: Record<string, unknown>,
  ): void => {
    if (LEVEL_ORDER[level] < LEVEL_ORDER[minLevel]) {
      return;
    }
    sink({
      level,
      message,
      timestampUtc: new Date().toISOString(),
      ...(context ? { context } : {}),
      ...(error !== undefined ? { error } : {}),
    });
  };

  return {
    debug: (message, context) => emit('debug', message, undefined, context),
    info: (message, context) => emit('info', message, undefined, context),
    warn: (message, context) => emit('warn', message, undefined, context),
    error: (message, error, context) => emit('error', message, error, context),
  };
}
