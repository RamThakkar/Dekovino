import {
  createContext,
  use,
  useCallback,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { decodeToken, isTokenExpired, type TokenClaims } from './token';
import { createMemoryStorage, type TokenStorage } from './storage';

/**
 * Reusable auth state for every app. Holds the token, derives claims, and exposes
 * permission/role checks for permission-aware navigation.
 *
 * SECURITY: client-side only. All authorization is enforced by the backend;
 * these checks only decide what the UI shows, never what the server permits.
 */
export interface AuthState {
  token: string | null;
  /** Current refresh token (in-memory). Used by the HttpClient to auto-refresh. */
  refreshToken: string | null;
  claims: TokenClaims | null;
  isAuthenticated: boolean;
  /** Store a new token pair (on login or after a silent refresh). */
  login: (accessToken: string, refreshToken: string) => void;
  /** Read the current refresh token imperatively (for the HttpClient). */
  getRefreshToken: () => string | null;
  logout: () => void;
  hasPermission: (permission: string) => boolean;
  hasAnyPermission: (...permissions: string[]) => boolean;
  isInRole: (role: string) => boolean;
}

const AuthContext = createContext<AuthState | undefined>(undefined);

export interface AuthProviderProps {
  children: ReactNode;
  /** Optional custom token storage (default: in-memory). */
  storage?: TokenStorage;
}

export function AuthProvider({ children, storage }: AuthProviderProps): ReactNode {
  const [store] = useState<TokenStorage>(() => storage ?? createMemoryStorage());
  const [token, setToken] = useState<string | null>(() => store.get());
  const [refreshToken, setRefreshToken] = useState<string | null>(null);

  // Ref mirror so the HttpClient (built once) always reads the LATEST refresh
  // token after rotation, without needing to be re-created.
  const refreshTokenRef = useRef<string | null>(null);

  const login = useCallback(
    (nextAccess: string, nextRefresh: string) => {
      store.set(nextAccess);
      setToken(nextAccess);
      setRefreshToken(nextRefresh);
      refreshTokenRef.current = nextRefresh;
    },
    [store],
  );

  const getRefreshToken = useCallback(() => refreshTokenRef.current, []);

  const logout = useCallback(() => {
    store.set(null);
    setToken(null);
    setRefreshToken(null);
    refreshTokenRef.current = null;
  }, [store]);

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
      refreshToken,
      claims,
      isAuthenticated: claims !== null,
      login,
      getRefreshToken,
      logout,
      hasPermission: (permission) => permissions.has(permission),
      hasAnyPermission: (...required) => required.some((p) => permissions.has(p)),
      isInRole: (role) => roles.has(role),
    };
  }, [token, refreshToken, claims, login, getRefreshToken, logout]);

  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth(): AuthState {
  const ctx = use(AuthContext);
  if (ctx === undefined) {
    throw new Error('useAuth must be used within an AuthProvider.');
  }
  return ctx;
}
