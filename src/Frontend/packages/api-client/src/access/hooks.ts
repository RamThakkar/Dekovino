import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import type { AuthApi } from './api';
import type { CurrentUser } from './schemas';

export const authKeys = {
  all: ['auth'] as const,
  me: () => [...authKeys.all, 'me'] as const,
};

/** The signed-in user. Only runs when `enabled` (there is a session). */
export function useCurrentUser(api: AuthApi, enabled: boolean): UseQueryResult<CurrentUser> {
  return useQuery({ queryKey: authKeys.me(), queryFn: () => api.me(), enabled, staleTime: 5 * 60_000 });
}
