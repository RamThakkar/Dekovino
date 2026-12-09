import { useRef, useState, type ReactNode } from 'react';
import { ApiError } from '@dekovino/api-client';
import { AuthProvider, type TokenStorage } from '@dekovino/auth';
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiProvider } from './api/ApiProvider';
import { ActivityOverlay } from './components/ActivityOverlay';
import { NotificationsProvider, useNotify, type Notify } from './notifications/Notifications';
import { ErrorBoundary } from './observability/ErrorBoundary';
import { logger } from './observability/logger';
import { SessionProvider } from './session/SessionProvider';
import { ThemeProvider, type Theme } from './theme/ThemeProvider';
import './shell.css';

export interface ThemeOptions {
  /** localStorage key for the chosen theme. */
  storageKey: string;
  defaultTheme?: Theme;
}

export interface AppProvidersProps {
  apiBaseUrl: string;
  /** Access token (memory) and refresh token (this tab) stores. */
  tokens: { access: TokenStorage; refresh: TokenStorage };
  theme?: ThemeOptions;
  /** Tests pass their own client (no retries). */
  queryClient?: QueryClient;
  children: ReactNode;
}

/**
 * Failed HTTP calls are already logged by the HttpClient. Anything else that breaks while loading
 * or saving (a response that doesn't match its schema, a bug in a handler) is logged here, so it
 * reaches the server log too.
 */
function logUnexpected(kind: 'query' | 'mutation', key: unknown, error: unknown): void {
  if (!(error instanceof ApiError)) {
    logger.error(kind === 'query' ? 'Loading data failed' : 'Saving data failed', error, {
      source: kind,
      key: JSON.stringify(key ?? null),
    });
  }
}

/** Retry a read twice when the server or network failed; never for answers like 400 or 404. */
function shouldRetry(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiError && error.status > 0 && error.status < 500) {
    return false;
  }
  return failureCount < 2;
}

function QueryProvider({ client, children }: { client?: QueryClient; children: ReactNode }): ReactNode {
  const notify = useNotify();
  const notifyRef = useRef<Notify>(notify);
  notifyRef.current = notify;

  const [queryClient] = useState(
    () =>
      client ??
      new QueryClient({
        defaultOptions: { queries: { retry: shouldRetry, refetchOnWindowFocus: false } },
        queryCache: new QueryCache({ onError: (error, query) => logUnexpected('query', query.queryKey, error) }),
        // Every failed change tells the user, unless the screen handles it (meta: { notifyOnError: false }).
        mutationCache: new MutationCache({
          onError: (error, _variables, _context, mutation) => {
            logUnexpected('mutation', mutation.options.mutationKey, error);
            if (mutation.meta?.notifyOnError !== false) {
              notifyRef.current.error(error);
            }
          },
        }),
      }),
  );
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

/** Every provider an app needs, in the right order. startApp renders this; tests can too. */
export function AppProviders({ apiBaseUrl, tokens, theme, queryClient, children }: AppProvidersProps): ReactNode {
  const content = (
    <NotificationsProvider>
      <AuthProvider storage={tokens.access} refreshStorage={tokens.refresh}>
        <QueryProvider {...(queryClient ? { client: queryClient } : {})}>
          <ApiProvider baseUrl={apiBaseUrl}>
            <SessionProvider>{children}</SessionProvider>
          </ApiProvider>
        </QueryProvider>
      </AuthProvider>
      <ActivityOverlay />
    </NotificationsProvider>
  );

  return (
    <ErrorBoundary>
      {theme ? (
        <ThemeProvider storageKey={theme.storageKey} {...(theme.defaultTheme ? { defaultTheme: theme.defaultTheme } : {})}>
          {content}
        </ThemeProvider>
      ) : (
        content
      )}
    </ErrorBoundary>
  );
}
