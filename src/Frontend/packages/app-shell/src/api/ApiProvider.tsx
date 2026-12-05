import { createContext, use, useState, type ReactNode } from 'react';
import { HttpClient } from '@dekovino/api-client';
import { useAuth } from '@dekovino/auth';
import { useQueryClient } from '@tanstack/react-query';
import { logger } from '../observability/logger';
import { reportApiError } from '../observability/reportApiError';
import { createApis, type Apis } from './apis';

const ApiContext = createContext<Apis | undefined>(undefined);

/**
 * Builds the one HttpClient for the app and wires it to the session: the access token on
 * every call, a silent refresh on 401, sign-out when the session can't be renewed, and
 * failed calls reported to the logger.
 */
export function ApiProvider({ baseUrl, children }: { baseUrl: string; children: ReactNode }): ReactNode {
  const auth = useAuth();
  const queryClient = useQueryClient();

  // The auth callbacks are stable, so the client is built once.
  const [apis] = useState<Apis>(() => {
    const http: HttpClient = new HttpClient({
      baseUrl,
      getToken: auth.getAccessToken,
      getRefreshToken: auth.getRefreshToken,
      refresh: async (refreshToken) => {
        try {
          const tokens = await built.auth.refresh(refreshToken);
          return tokens.passwordChangeRequired ? null : tokens;
        } catch {
          return null;
        }
      },
      onTokensRefreshed: (tokens) => auth.login(tokens.accessToken, tokens.refreshToken),
      onUnauthorized: () => {
        auth.logout();
        queryClient.clear();
      },
      onError: reportApiError(logger),
    });
    const built = createApis(http);
    return built;
  });

  return <ApiContext value={apis}>{children}</ApiContext>;
}

/** The app's endpoint modules: `const { overview } = useApi()`. */
export function useApi(): Apis {
  const apis = use(ApiContext);
  if (apis === undefined) {
    throw new Error('useApi must be used inside the app providers (startApp).');
  }
  return apis;
}
