import {
  createContext,
  use,
  useCallback,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { decodeToken, isTokenExpired, type TokenClaims } from './token';
import { createMemoryStorage, type TokenStorage } from './storage';

/**
 * Reusable auth state for every app. Holds the tokens, derives claims, and exposes
 * permission/role checks for permission-aware navigation.
 *
 * SECURITY: client-side only. All authorization is enforced by the backend;
 * these checks only decide what the UI shows, never what the server permits.
 */
export interface AuthState {
  token: string | null;
  claims: TokenClaims | null;
  isAuthenticated: boolean;
  /** Store a new token pair (on sign-in or after a silent refresh). */
  login: (accessToken: string, refreshToken: string) => void;
  /** The current access token, read imperatively (for the HttpClient). */
  getAccessToken: () => string | null;
  /** The current refresh token, read imperatively (for the HttpClient and sign-out). */
  getRefreshToken: () => string | null;
  logout: () => void;
  hasPermission: (permission: string) => boolean;
  hasAnyPermission: (...permissions: string[]) => boolean;
  isInRole: (role: string) => boolean;
}

const AuthContext = createContext<AuthState | undefined>(undefined);

export interface AuthProviderProps {
  children: ReactNode;
  /** Where the access token lives. Default: memory. */
  storage?: TokenStorage;
  /** Where the refresh token lives. Default: memory (a reload signs the user out). */
  refreshStorage?: TokenStorage;
}

export function AuthProvider({ children, storage, refreshStorage }: AuthProviderProps): ReactNode {
  // Both stores are read imperatively, so the HttpClient (built once) always sees the
  // latest tokens after a rotation without being re-created.
  const [store] = useState<TokenStorage>(() => storage ?? createMemoryStorage());
  const [refreshStore] = useState<TokenStorage>(() => refreshStorage ?? createMemoryStorage());
  const [token, setToken] = useState<string | null>(() => store.get());

  const login = useCallback(
    (nextAccess: string, nextRefresh: string) => {
      store.set(nextAccess);
      refreshStore.set(nextRefresh);
      setToken(nextAccess);
    },
    [store, refreshStore],
  );

  const getAccessToken = useCallback(() => store.get(), [store]);
  const getRefreshToken = useCallback(() => refreshStore.get(), [refreshStore]);

  const logout = useCallback(() => {
    store.set(null);
    refreshStore.set(null);
    setToken(null);
  }, [store, refreshStore]);

  const claims = useMemo<TokenClaims | null>(() => {
    if (token === null) {
      return null;
    }
    const decoded = decodeToken(token);
    if (decoded === null || isTokenExpired(decoded)) {
      return null;
    }
    return decoded;
  }, [token]);

  const value = useMemo<AuthState>(() => {
    const permissions = new Set(claims?.permissions ?? []);
    const roles = new Set(claims?.roles ?? []);
    return {
      token,
      claims,
      isAuthenticated: claims !== null,
      login,
      getAccessToken,
      getRefreshToken,
      logout,
      hasPermission: (permission) => permissions.has(permission),
      hasAnyPermission: (...required) => required.some((p) => permissions.has(p)),
      isInRole: (role) => roles.has(role),
    };
  }, [token, claims, login, getAccessToken, getRefreshToken, logout]);

  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth(): AuthState {
  const ctx = use(AuthContext);
  if (ctx === undefined) {
    throw new Error('useAuth must be used within an AuthProvider.');
  }
  return ctx;
}
