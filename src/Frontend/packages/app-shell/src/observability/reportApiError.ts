import type { ApiError } from '@dekovino/api-client';
import type { Logger } from './logger';

/**
 * What to log for a failed API call. Server errors and unreachable servers are logged
 * (and so reach the server log); expected answers such as 400, 404 or 409 are console
 * debug only, because the server has already logged them.
 */
export function reportApiError(logger: Logger): (error: ApiError) => void {
  return (error) => {
    const context = {
      source: 'api',
      request: error.request,
      status: error.status,
      correlationId: error.correlationId,
      ...(error.traceId ? { traceId: error.traceId } : {}),
    };
    if (error.status === 0) {
      logger.warn('API request failed: the server could not be reached', error, context);
    } else if (error.status >= 500) {
      logger.error('API request failed', error, context);
    } else {
      logger.debug('API request was refused', { ...context, message: error.message });
    }
  };
}
