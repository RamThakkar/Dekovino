import type { Logger } from './logger';

// Browser noise that isn't an app error.
const IGNORED = [/ResizeObserver loop/i];

/**
 * Routes uncaught errors and unhandled promise rejections to the logger, so nothing that
 * breaks in a user's browser goes unseen. Returns a function that removes the handlers.
 */
export function registerGlobalErrorHandlers(logger: Logger): () => void {
  const onError = (event: ErrorEvent): void => {
    if (IGNORED.some((pattern) => pattern.test(event.message))) {
      return;
    }
    logger.error('Uncaught error', event.error ?? event.message, {
      source: 'window.onerror',
      filename: event.filename,
      line: event.lineno,
      column: event.colno,
    });
  };

  const onRejection = (event: PromiseRejectionEvent): void => {
    logger.error('Unhandled promise rejection', event.reason, { source: 'window.onunhandledrejection' });
  };

  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onRejection);
  return () => {
    window.removeEventListener('error', onError);
    window.removeEventListener('unhandledrejection', onRejection);
  };
}
