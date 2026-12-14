import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { authKeys, useCurrentUser, type CurrentUser } from '@dekovino/api-client';
import { useAuth } from '@dekovino/auth';
import { useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { useApi } from '../api/ApiProvider';
import { useTransient } from '../notifications/useTransient';

export type SessionStatus = 'restoring' | 'signedOut' | 'signedIn';

export interface Session {
  /** restoring: renewing the tab's saved session after a reload. */
  status: SessionStatus;
  /** The signed-in user (GET /api/auth/me), once loaded. */
  user: CurrentUser | undefined;
  userQuery: UseQueryResult<CurrentUser>;
  /** Signs in with an email, or with `{ mobile }`. */
  signIn(identity: string | { mobile: string }, password: string): Promise<void>;
  /** Starts a session from tokens issued by another sign-in (the customer's mobile code). */
  signInWithTokens(tokens: { accessToken: string; refreshToken: string }): void;
  changePassword(currentPassword: string, newPassword: string): Promise<void>;
  signOut(): Promise<void>;
  /** True when the person typed their sign-in on this page (not a session restored after a reload). */
  signedInHere: boolean;
  /** Why the account that just signed in was turned away; the sign-in screen shows it. */
  accessNotice: string | undefined;
  /** Signs the account out and leaves `message` for the sign-in screen (the account may not use this app). */
  denyAccess(message: string): Promise<void>;
  clearAccessNotice(): void;
}

const SessionContext = createContext<Session | undefined>(undefined);

/**
 * The user's session on top of the token store: sign-in, sign-out, password change, and
 * renewing the session after a page reload from the refresh token kept for this tab.
 */
export function SessionProvider({ children }: { children: ReactNode }): ReactNode {
  const auth = useAuth();
  const api = useApi();
  const queryClient = useQueryClient();
  const [signedInHere, setSignedInHere] = useState(false);
  const [accessNotice, setAccessNotice] = useTransient<string | undefined>(undefined, 10000);
  const [restoring, setRestoring] = useState(() => !auth.isAuthenticated && auth.getRefreshToken() !== null);

  // Once per page load. A refresh token works once (the API rotates it and ends the whole
  // session if an old one is reused), so React's development double effect must not send it twice.
  const restoreStarted = useRef(false);
  useEffect(() => {
    if (!restoring || restoreStarted.current) {
      return;
    }
    restoreStarted.current = true;
    const refreshToken = auth.getRefreshToken();
    if (refreshToken === null) {
      setRestoring(false);
      return;
    }
    api.auth
      .refresh(refreshToken)
      .then((tokens) => auth.login(tokens.accessToken, tokens.refreshToken))
      .catch(() => auth.logout())
      .finally(() => setRestoring(false));
  }, [restoring, auth, api]);

  const userQuery = useCurrentUser(api.auth, auth.isAuthenticated && !restoring);

  const signIn = useCallback(
    async (identity: string | { mobile: string }, password: string) => {
      const tokens = await api.auth.login(typeof identity === 'string' ? identity.trim() : { mobile: identity.mobile.trim() }, password);
      queryClient.removeQueries({ queryKey: authKeys.all });
      setAccessNotice(undefined);
      setSignedInHere(true);
      auth.login(tokens.accessToken, tokens.refreshToken);
    },
    [api, auth, queryClient, setAccessNotice],
  );

  const signInWithTokens = useCallback(
    (tokens: { accessToken: string; refreshToken: string }) => {
      queryClient.removeQueries({ queryKey: authKeys.all });
      auth.login(tokens.accessToken, tokens.refreshToken);
    },
    [auth, queryClient],
  );

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      const tokens = await api.auth.changePassword(currentPassword, newPassword);
      auth.login(tokens.accessToken, tokens.refreshToken);
      await queryClient.invalidateQueries({ queryKey: authKeys.all });
    },
    [api, auth, queryClient],
  );

  const signOut = useCallback(async () => {
    const refreshToken = auth.getRefreshToken();
    if (refreshToken !== null) {
      // Revokes the refresh token on the server; sign out locally even if that fails.
      await api.auth.logout(refreshToken).catch(() => undefined);
    }
    auth.logout();
    queryClient.clear();
    setSignedInHere(false);
  }, [api, auth, queryClient]);

  const denyAccess = useCallback(
    async (message: string) => {
      await signOut();
      setAccessNotice(message);
    },
    [signOut, setAccessNotice],
  );
  const clearAccessNotice = useCallback(() => setAccessNotice(undefined), [setAccessNotice]);

  const session = useMemo<Session>(
    () => ({
      status: restoring ? 'restoring' : auth.isAuthenticated ? 'signedIn' : 'signedOut',
      user: userQuery.data,
      userQuery,
      signIn,
      signInWithTokens,
      changePassword,
      signOut,
      signedInHere,
      accessNotice,
      denyAccess,
      clearAccessNotice,
    }),
    [restoring, auth.isAuthenticated, userQuery, signIn, signInWithTokens, changePassword, signOut, signedInHere, accessNotice, denyAccess, clearAccessNotice],
  );

  return <SessionContext value={session}>{children}</SessionContext>;
}

export function useSession(): Session {
  const session = use(SessionContext);
  if (session === undefined) {
    throw new Error('useSession must be used inside the app providers (startApp).');
  }
  return session;
}
