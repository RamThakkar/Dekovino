import { logger } from './logger';

/**
 * Registers window-level handlers so NOTHING slips through:
 *  - uncaught synchronous errors (window 'error')
 *  - unhandled promise rejections (window 'unhandledrejection')
 * Both are routed to the central logger. Call once at app startup.
 */
export function registerGlobalErrorHandlers(): void {
  window.addEventListener('error', (event) => {
    logger.error('Uncaught error', event.error ?? event.message, {
      source: 'window.onerror',
      filename: event.filename,
      line: event.lineno,
      column: event.colno,
    });
  });

  window.addEventListener('unhandledrejection', (event) => {
    logger.error('Unhandled promise rejection', event.reason, {
      source: 'window.onunhandledrejection',
    });
  });
}
