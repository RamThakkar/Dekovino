import { StrictMode, type ReactNode } from 'react';
import type { AuthResponse, CurrentUser } from '@dekovino/api-client';
import { createMemoryStorage, createSessionStorage } from '@dekovino/auth';
import { createTestQueryClient, fakeJwt, render, userEvent } from '@dekovino/testing';
import { AppProviders } from './AppProviders';
import { RequireSignIn, type SignInOptions } from './session/RequireSignIn';

/** The API origin the test helpers use; point MSW handlers at it. */
export const testApiBaseUrl = 'http://api.test';

/** The key the refresh token is kept under in tests. */
export const testSessionKey = 'dk-test-session';

export interface RenderInAppOptions {
  /** Start signed in with this access token. */
  accessToken?: string;
  /** A refresh token saved for this tab, as after a reload. */
  refreshToken?: string;
  /** Put the UI behind the sign-in gate. */
  signIn?: SignInOptions;
  /** Use the app's own QueryClient (retries, error notices) instead of the test one. */
  appQueryClient?: boolean;
}

/**
 * Renders UI inside the real app providers (StrictMode, as in the app), so a test covers the
 * HttpClient, session, notices and error handling together, with MSW standing in for the API.
 */
export function renderInApp(ui: ReactNode, options: RenderInAppOptions = {}) {
  const tokens = { access: createMemoryStorage(), refresh: createSessionStorage(testSessionKey) };
  if (options.accessToken) {
    tokens.access.set(options.accessToken);
  }
  if (options.refreshToken) {
    tokens.refresh.set(options.refreshToken);
  }
  const content = options.signIn ? <RequireSignIn options={options.signIn}>{ui}</RequireSignIn> : ui;
  const result = render(
    <StrictMode>
      <AppProviders
        apiBaseUrl={testApiBaseUrl}
        tokens={tokens}
        {...(options.appQueryClient ? {} : { queryClient: createTestQueryClient() })}
      >
        {content}
      </AppProviders>
    </StrictMode>,
  );
  return { ...result, user: userEvent.setup(), tokens };
}

/** Sample API responses for tests. */
export const fixtures = {
  tokens(overrides: Partial<AuthResponse> = {}): AuthResponse {
    const later = new Date(Date.now() + 3_600_000).toISOString();
    return {
      accessToken: fakeJwt(),
      accessTokenExpiresAtUtc: later,
      refreshToken: `refresh-${Math.random().toString(36).slice(2)}`,
      refreshTokenExpiresAtUtc: later,
      passwordChangeRequired: false,
      ...overrides,
    };
  },
  user(overrides: Partial<CurrentUser> = {}): CurrentUser {
    return {
      id: '3f2c1d4e-5b6a-4c7d-8e9f-0a1b2c3d4e5f',
      email: 'admin@dekovino.local',
      fullName: 'Platform Admin',
      tenantId: null,
      roles: ['SuperAdmin'],
      permissions: ['SuperAdmin.Overview.View'],
      passwordChangeRequired: false,
      ...overrides,
    };
  },
};
