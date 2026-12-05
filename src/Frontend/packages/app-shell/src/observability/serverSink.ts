import { errorDetails, errorIds } from './errorDetails';
import type { LogEntry, LogSink } from './logger';

export interface ServerSinkOptions {
  /** Absolute URL of POST /api/client-logs. */
  url: string;
  /** Which app sends the entries, e.g. `super-admin`. */
  app: string;
  release: string;
  /**
   * The signed-in user's access token, if any. Signed-in entries can be logged at Error;
   * the server caps anonymous ones at Warning so strangers can't trigger error alarms.
   */
  getToken?: () => string | null;
  /** The same entry within this many milliseconds is sent once. Default 10 seconds. */
  dedupeMs?: number;
  fetchImpl?: typeof fetch;
  now?: () => number;
}

/** The body POST /api/client-logs accepts (ClientLogEntry in BuildingBlocks.Api). */
export interface ClientLogPayload {
  level: string;
  message: string;
  timestampUtc: string;
  context: {
    app: string;
    release: string;
    url: string;
    source?: string;
    correlationId?: string;
    traceId?: string;
    details?: string;
  };
}

/** Builds the wire payload for one entry. */
export function toClientLog(entry: LogEntry, app: string, release: string): ClientLogPayload {
  const context = entry.context ?? {};
  const text = (key: string): string | undefined =>
    typeof context[key] === 'string' ? (context[key] as string) : undefined;
  const ids = errorIds(entry.error);
  const extra = Object.fromEntries(
    Object.entries(context).filter(([key]) => !['source', 'correlationId', 'traceId'].includes(key)),
  );
  const details = [errorDetails(entry.error), Object.keys(extra).length ? `Context: ${safeJson(extra)}` : undefined]
    .filter(Boolean)
    .join('\n');

  return {
    level: entry.level,
    message: entry.message,
    timestampUtc: entry.timestampUtc,
    context: {
      app,
      release,
      url: window.location.href,
      ...optional('source', text('source')),
      ...optional('correlationId', text('correlationId') ?? ids.correlationId),
      ...optional('traceId', text('traceId') ?? ids.traceId),
      ...optional('details', details || undefined),
    },
  };
}

/**
 * Sends entries to the server log relay. Uses fetch with keepalive (it survives the page
 * closing, like sendBeacon) because it can carry the Authorization header. Never throws,
 * never logs its own failures (that would loop), and sends a repeating error once per
 * window so one broken screen can't use up the relay's per-minute limit.
 */
export function createServerSink(options: ServerSinkOptions): LogSink {
  const dedupeMs = options.dedupeMs ?? 10_000;
  const now = options.now ?? (() => Date.now());
  const recent = new Map<string, number>();

  return (entry) => {
    try {
      const payload = toClientLog(entry, options.app, options.release);
      const key = `${payload.level}|${payload.message}|${payload.context.details?.split('\n')[0] ?? ''}`;
      const at = now();
      const last = recent.get(key);
      if (last !== undefined && at - last < dedupeMs) {
        return;
      }
      if (recent.size > 200) {
        recent.clear();
      }
      recent.set(key, at);

      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      const token = options.getToken?.();
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
      const send = options.fetchImpl ?? fetch;
      void send(options.url, { method: 'POST', keepalive: true, headers, body: JSON.stringify(payload) }).catch(
        () => undefined,
      );
    } catch {
      // Logging must never break the app.
    }
  };
}

function optional<K extends string>(key: K, value: string | undefined): Partial<Record<K, string>> {
  return value === undefined ? {} : ({ [key]: value } as Record<K, string>);
}

function safeJson(value: unknown): string {
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}
