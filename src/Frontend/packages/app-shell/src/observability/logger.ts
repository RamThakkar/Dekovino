/**
 * Frontend logging abstraction. One place decides WHERE logs go, so app code never
 * calls console.* directly: the console while developing, and the server
 * (POST /api/client-logs, then CloudWatch) so errors in users' browsers are seen.
 */

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export const LOG_LEVELS: readonly LogLevel[] = ['debug', 'info', 'warn', 'error'];

export interface LogEntry {
  level: LogLevel;
  message: string;
  /** Structured context (correlation id, trace id, source, etc.). */
  context?: Record<string, unknown>;
  /** Original error, if any. */
  error?: unknown;
  timestampUtc: string;
}

/** Destination for log entries (console, the server, ...). */
export type LogSink = (entry: LogEntry) => void;

export interface Logger {
  debug(message: string, context?: Record<string, unknown>): void;
  info(message: string, context?: Record<string, unknown>): void;
  warn(message: string, error?: unknown, context?: Record<string, unknown>): void;
  error(message: string, error?: unknown, context?: Record<string, unknown>): void;
}

export function isAtLeast(level: LogLevel, minimum: LogLevel): boolean {
  return LOG_LEVELS.indexOf(level) >= LOG_LEVELS.indexOf(minimum);
}

/** Structured console output. */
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
      console.warn(entry.message, entry.error ?? '', payload);
      break;
    case 'error':
      console.error(entry.message, entry.error ?? '', payload);
      break;
  }
};

/** Passes on entries at `minimum` or above. */
export function atLevel(minimum: LogLevel, sink: LogSink): LogSink {
  return (entry) => {
    if (isAtLeast(entry.level, minimum)) {
      sink(entry);
    }
  };
}

/** Sends every entry to each sink; one failing sink never stops the others. */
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

export function createLogger(sink: LogSink = consoleSink): Logger {
  const emit = (level: LogLevel, message: string, error?: unknown, context?: Record<string, unknown>): void => {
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
    warn: (message, error, context) => emit('warn', message, error, context),
    error: (message, error, context) => emit('error', message, error, context),
  };
}

let current: Logger = createLogger();

/**
 * The app logger. Import it anywhere; startApp points it at the configured sinks.
 * Before that (and in unit tests) it writes to the console.
 */
export const logger: Logger = {
  debug: (message, context) => current.debug(message, context),
  info: (message, context) => current.info(message, context),
  warn: (message, error, context) => current.warn(message, error, context),
  error: (message, error, context) => current.error(message, error, context),
};

/** Replaces the logger behind {@link logger}. Called once by startApp. */
export function configureLogger(next: Logger): void {
  current = next;
}
