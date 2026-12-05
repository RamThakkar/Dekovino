import { act, describe, expect, fakeJwt, it, renderHook } from '@dekovino/testing';
import type { ReactNode } from 'react';
import { AuthProvider, useAuth } from './AuthContext';
import { createMemoryStorage, createSessionStorage } from './storage';

function setup() {
  const access = createMemoryStorage();
  const refresh = createSessionStorage('dk-test-session');
  const wrapper = ({ children }: { children: ReactNode }) => (
    <AuthProvider storage={access} refreshStorage={refresh}>
      {children}
    </AuthProvider>
  );
  return { access, ...renderHook(() => useAuth(), { wrapper }) };
}

describe('AuthProvider', () => {
  it('keeps the access token in memory and the refresh token for this tab only', () => {
    const { result, access } = setup();
    const token = fakeJwt({ permission: ['SuperAdmin.Overview.View'], role: 'SuperAdmin' });

    act(() => result.current.login(token, 'refresh-1'));

    expect(result.current.isAuthenticated).toBe(true);
    expect(access.get()).toBe(token);
    expect(result.current.getRefreshToken()).toBe('refresh-1');
    expect(window.sessionStorage.getItem('dk-test-session')).toBe('refresh-1');
    expect(window.localStorage.length).toBe(0);
    expect(result.current.hasPermission('SuperAdmin.Overview.View')).toBe(true);
    expect(result.current.isInRole('SuperAdmin')).toBe(true);
  });

  it('forgets both tokens on sign-out', () => {
    const { result } = setup();
    act(() => result.current.login(fakeJwt(), 'refresh-1'));

    act(() => result.current.logout());

    expect(result.current.isAuthenticated).toBe(false);
    expect(result.current.getAccessToken()).toBeNull();
    expect(window.sessionStorage.getItem('dk-test-session')).toBeNull();
  });

  it('treats an expired access token as signed out', () => {
    const { result } = setup();

    act(() => result.current.login(fakeJwt({ exp: Math.floor(Date.now() / 1000) - 10 }), 'refresh-1'));

    expect(result.current.isAuthenticated).toBe(false);
  });
});
