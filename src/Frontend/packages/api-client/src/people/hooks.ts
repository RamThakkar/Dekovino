import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { PageParams } from '../paging';
import type { PeopleApi } from './api';

export const peopleKeys = {
  all: ['people'] as const,
  userOptions: ['people', 'user-options'] as const,
  users: (p: object) => [...peopleKeys.all, 'users', p] as const,
  workAreas: ['people', 'work-areas'] as const,
  designers: (p: object) => [...peopleKeys.all, 'designers', p] as const,
  dashboards: ['people', 'dashboards'] as const,
  grants: (p: object) => [...peopleKeys.all, 'grants', p] as const,
};

const listed = { placeholderData: <T,>(prev: T) => prev };
const options = { staleTime: 5 * 60_000 };
export const useUserOptions = (api: PeopleApi) => useQuery({ queryKey: peopleKeys.userOptions, queryFn: api.userOptions, ...options });
export const useManagedUsers = (api: PeopleApi, p: { search?: string; role?: string } & PageParams = {}) => useQuery({ queryKey: peopleKeys.users(p), queryFn: () => api.users(p), ...listed });
export const useWorkAreas = (api: PeopleApi) => useQuery({ queryKey: peopleKeys.workAreas, queryFn: api.workAreas, ...options });
export const useDesigners = (api: PeopleApi, p: { search?: string } & PageParams = {}) => useQuery({ queryKey: peopleKeys.designers(p), queryFn: () => api.designers(p), ...listed });
export const useDashboards = (api: PeopleApi) => useQuery({ queryKey: peopleKeys.dashboards, queryFn: api.dashboards, ...options });
export const useDashboardGrants = (api: PeopleApi, p: { search?: string; clientId?: string; status?: 'Active' | 'Expired' } & PageParams = {}) =>
  useQuery({ queryKey: peopleKeys.grants(p), queryFn: () => api.dashboardGrants(p), ...listed });

/** A change to a user, designer or grant refreshes every people list. Forms show their own errors. */
export function usePeopleMutation<TInput, TResult>(fn: (input: TInput) => Promise<TResult>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    meta: { notifyOnError: false },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: peopleKeys.all }); },
  });
}
