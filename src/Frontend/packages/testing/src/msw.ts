import { setupServer } from 'msw/node';
import type { RequestHandler } from 'msw';
import { afterAll, afterEach, beforeAll } from 'vitest';

/** Builds an MSW server that stands in for the backend in component and integration tests. */
export function createMockServer(...handlers: RequestHandler[]): ReturnType<typeof setupServer> {
  return setupServer(...handlers);
}

/**
 * Starts a mock backend for the current test file and resets it between tests. Any request
 * without a handler fails the test, so a screen can't call an endpoint the test didn't expect.
 */
export function setupMockServer(...handlers: RequestHandler[]): ReturnType<typeof setupServer> {
  const server = setupServer(...handlers);
  beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
  afterEach(() => server.resetHandlers());
  afterAll(() => server.close());
  return server;
}
