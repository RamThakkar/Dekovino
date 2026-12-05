import { useMutation, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import type { MyNotificationsApi } from './api';
import type { PagedNotices, SearchMyNotificationsParams } from './schemas';

export const myNotificationKeys = {
  all: ['my-notifications'] as const,
  list: (params: SearchMyNotificationsParams) => [...myNotificationKeys.all, 'list', params] as const,
};

export function useMyNotifications(api: MyNotificationsApi, params: SearchMyNotificationsParams): UseQueryResult<PagedNotices> {
  return useQuery({ queryKey: myNotificationKeys.list(params), queryFn: () => api.search(params) });
}

/** How many notifications are unread (for the bell). */
export function useUnreadNotificationCount(api: MyNotificationsApi): number {
  return useMyNotifications(api, { pendingOnly: true, pageSize: 1 }).data?.totalCount ?? 0;
}

export function useAcknowledgeNotification(api: MyNotificationsApi) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.acknowledge(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: myNotificationKeys.all }),
  });
}
