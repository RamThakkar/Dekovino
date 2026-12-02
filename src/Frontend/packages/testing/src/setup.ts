/**
 * Shared Vitest setup. Apps reference this from their vite.config `setupFiles`
 * so every suite gets jest-dom matchers and automatic cleanup. (MSW server
 * lifecycle is opt-in per suite via the exported `server` to keep setup minimal.)
 */
import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

afterEach(() => {
  cleanup();
});
