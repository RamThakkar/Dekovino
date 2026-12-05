import { ApiError } from '@dekovino/api-client';

const MAX_DETAILS = 8000;

/**
 * Everything a developer needs to find a client-side error, as text: the error name and
 * message, the stack (and causes), and for API errors the request, status and the ids to
 * search the server logs by.
 */
export function errorDetails(error: unknown): string | undefined {
  if (error === undefined || error === null) {
    return undefined;
  }
  return describe(error, 0).slice(0, MAX_DETAILS);
}

function describe(error: unknown, depth: number): string {
  if (error instanceof ApiError) {
    const ids = [`correlationId=${error.correlationId}`, error.traceId ? `traceId=${error.traceId}` : undefined]
      .filter(Boolean)
      .join(' ');
    return `ApiError: ${error.message} (${error.request} -> HTTP ${error.status}) ${ids}`;
  }
  if (error instanceof Error) {
    const head = `${error.name}: ${error.message}`;
    const stack = error.stack && !error.stack.startsWith(head) ? `${head}\n${error.stack}` : (error.stack ?? head);
    const cause = error.cause !== undefined && depth < 3 ? `\nCaused by: ${describe(error.cause, depth + 1)}` : '';
    return stack + cause;
  }
  if (typeof error === 'string') {
    return error;
  }
  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}

/** The ids that link a client log entry to the server's logs, when the error has them. */
export function errorIds(error: unknown): { correlationId?: string; traceId?: string } {
  if (!(error instanceof ApiError)) {
    return {};
  }
  return { correlationId: error.correlationId, ...(error.traceId ? { traceId: error.traceId } : {}) };
}
