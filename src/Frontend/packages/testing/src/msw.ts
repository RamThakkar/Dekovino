import { setupServer, type SetupServerApi } from 'msw/node';
import type { RequestHandler } from 'msw';

/**
 * Builds an MSW server for mocking the backend in component/integration tests.
 * Usage in a test suite:
 *
 *   const server = createMockServer(handlers);
 *   beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
 *   afterEach(() => server.resetHandlers());
 *   afterAll(() => server.close());
 */
export function createMockServer(...handlers: RequestHandler[]): SetupServerApi {
  return setupServer(...handlers);
}
