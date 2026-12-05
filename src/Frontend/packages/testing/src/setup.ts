/**
 * Shared Vitest setup (vitest.config.ts setupFiles): jest-dom matchers, cleanup after
 * every test, and a clean browser storage so tests never leak sessions into each other.
 */
import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

afterEach(() => {
  cleanup();
  window.sessionStorage.clear();
  window.localStorage.clear();
});
