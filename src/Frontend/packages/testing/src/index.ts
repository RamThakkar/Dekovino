/**
 * The one import for frontend tests. Packages and apps depend on @dekovino/testing only,
 * so the test tools (Vitest, Testing Library, MSW) have one version, set here. Importing it
 * also brings the jest-dom matchers' types (toBeInTheDocument, ...).
 */
import '@testing-library/jest-dom/vitest';

export { describe, it, expect, vi, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
export { render, screen, waitFor, within, act, renderHook, fireEvent } from '@testing-library/react';
export { default as userEvent } from '@testing-library/user-event';
export { http, HttpResponse, delay } from 'msw';
export {
  renderWithProviders,
  createTestQueryClient,
  type RenderWithProvidersOptions,
} from './renderWithProviders';
export { createMockServer, setupMockServer } from './msw';
export { fakeJwt } from './tokens';
