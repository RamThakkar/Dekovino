import { ApiError } from '@dekovino/api-client';
import { describe, expect, it, vi } from '@dekovino/testing';
import { registerGlobalErrorHandlers } from './globalErrorHandlers';
import { atLevel, createLogger, type LogEntry } from './logger';
import { reportApiError } from './reportApiError';
import { createServerSink, toClientLog } from './serverSink';

const apiError = (status: number) =>
  new ApiError({
    status,
    message: status === 0 ? 'fetch failed' : 'Boom',
    correlationId: 'corr-1',
    request: 'GET /api/overview',
    ...(status ? { problem: { traceId: 'trace-1' } } : {}),
  });

function sent(fetchImpl: { mock: { calls: unknown[][] } }, call = 0) {
  const [url, init] = fetchImpl.mock.calls[call] as [string, RequestInit];
  return { url, init, body: JSON.parse(init.body as string) as ReturnType<typeof toClientLog> };
}

describe('server log sink', () => {
  it('posts the entry in the shape POST /api/client-logs accepts, with the error details', () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 202 }));
    const sink = createServerSink({ url: 'http://api.test/api/client-logs', app: 'super-admin', release: 'r1', getToken: () => 'tok', fetchImpl });

    createLogger(sink).error('Saving failed', new TypeError('x is undefined'), { source: 'orders', orderId: 42 });

    const { url, init, body } = sent(fetchImpl);
    expect(url).toBe('http://api.test/api/client-logs');
    expect(init.keepalive).toBe(true);
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer tok');
    expect(body.level).toBe('error');
    expect(body.message).toBe('Saving failed');
    expect(body.context).toMatchObject({ app: 'super-admin', release: 'r1', source: 'orders', url: window.location.href });
    expect(body.context.details).toContain('TypeError: x is undefined');
    expect(body.context.details).toContain('"orderId":42');
  });

  it('links an API error to the server logs by its correlation and trace ids', () => {
    const payload = toClientLog(
      { level: 'error', message: 'API request failed', error: apiError(500), timestampUtc: '2026-01-01T00:00:00Z' },
      'super-admin',
      'r1',
    );

    expect(payload.context.correlationId).toBe('corr-1');
    expect(payload.context.traceId).toBe('trace-1');
    expect(payload.context.details).toContain('GET /api/overview -> HTTP 500');
  });

  it('sends anonymously when nobody is signed in', () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 202 }));
    createLogger(createServerSink({ url: 'u', app: 'a', release: 'r', getToken: () => null, fetchImpl })).warn('w');

    expect((sent(fetchImpl).init.headers as Record<string, string>).Authorization).toBeUndefined();
  });

  it('sends a repeating error once per window, so one broken screen cannot flood the relay', () => {
    let now = 0;
    const fetchImpl = vi.fn(async () => new Response(null, { status: 202 }));
    const log = createLogger(createServerSink({ url: 'u', app: 'a', release: 'r', fetchImpl, now: () => now, dedupeMs: 10_000 }));

    log.error('Same thing', new Error('same'));
    log.error('Same thing', new Error('same'));
    now = 10_001;
    log.error('Same thing', new Error('same'));
    log.error('Something else', new Error('other'));

    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it('never throws, even when the network call fails', () => {
    const fetchImpl = vi.fn(() => Promise.reject(new Error('offline')));
    const log = createLogger(createServerSink({ url: 'u', app: 'a', release: 'r', fetchImpl }));

    expect(() => log.error('x', new Error('y'))).not.toThrow();
  });

  it('only passes entries at the configured level or above', () => {
    const seen: LogEntry[] = [];
    const log = createLogger(atLevel('warn', (entry) => seen.push(entry)));

    log.debug('d');
    log.info('i');
    log.warn('w');
    log.error('e');

    expect(seen.map((e) => e.level)).toEqual(['warn', 'error']);
  });
});

describe('API errors in the log', () => {
  it('logs server errors as errors and unreachable servers as warnings', () => {
    const logger = { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() };
    const report = reportApiError(logger);

    report(apiError(500));
    report(apiError(0));
    report(apiError(404));

    expect(logger.error).toHaveBeenCalledTimes(1);
    expect(logger.warn).toHaveBeenCalledTimes(1);
    // A 404 is an expected answer the server already logged: console only.
    expect(logger.debug).toHaveBeenCalledTimes(1);
  });
});

describe('global error handlers', () => {
  it('logs uncaught errors and unhandled rejections, and can be removed', () => {
    const logger = { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() };
    const remove = registerGlobalErrorHandlers(logger);
    const error = new Error('kaboom');

    window.dispatchEvent(new ErrorEvent('error', { error, message: 'kaboom' }));
    const rejection = new Event('unhandledrejection') as PromiseRejectionEvent;
    Object.defineProperty(rejection, 'reason', { value: 'no reason' });
    window.dispatchEvent(rejection);
    window.dispatchEvent(new ErrorEvent('error', { message: 'ResizeObserver loop completed with undelivered notifications.' }));
    remove();
    // No error object: Vitest would report an unhandled one once no listener is left.
    window.dispatchEvent(new ErrorEvent('error', { message: 'after removal' }));

    expect(logger.error).toHaveBeenCalledTimes(2);
    expect(logger.error).toHaveBeenNthCalledWith(1, 'Uncaught error', error, expect.objectContaining({ source: 'window.onerror' }));
    expect(logger.error).toHaveBeenNthCalledWith(2, 'Unhandled promise rejection', 'no reason', expect.anything());
  });
});
