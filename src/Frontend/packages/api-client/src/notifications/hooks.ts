import { useMutation, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import type { MyNotificationsApi, NotificationsAdminApi } from './api';
import type { AdminNoticeParams, PagedNotices, SearchMyNotificationsParams } from './schemas';

export const myNotificationKeys = {
  all: ['my-notifications'] as const,
  list: (params: SearchMyNotificationsParams) => [...myNotificationKeys.all, 'list', params] as const,
};

export function useMyNotifications(api: MyNotificationsApi, params: SearchMyNotificationsParams): UseQueryResult<PagedNotices> {
  return useQuery({ queryKey: myNotificationKeys.list(params), queryFn: () => api.search(params), placeholderData: (prev) => prev });
}

/** How often an open app asks for new notifications (only while the tab is showing), so a new order or update pops up without a reload. */
export const LIVE_NOTICE_REFRESH = { refetchInterval: 15_000, refetchIntervalInBackground: false, refetchOnWindowFocus: true } as const;

/** The newest unread notifications and how many are unread (for the bell and the pop-ups), refreshed while the app is open. */
export function useUnreadNotifications(api: MyNotificationsApi) {
  const params = { pendingOnly: true, pageSize: 5 };
  const query = useQuery({ queryKey: myNotificationKeys.list(params), queryFn: () => api.search(params), placeholderData: (prev) => prev, ...LIVE_NOTICE_REFRESH });
  return { count: query.data?.totalCount ?? 0, items: query.data?.items ?? [], ready: query.isSuccess };
}

/** How many notifications are unread (for the bell). */
export function useUnreadNotificationCount(api: MyNotificationsApi): number {
  return useUnreadNotifications(api).count;
}

export function useAcknowledgeNotification(api: MyNotificationsApi) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.acknowledge(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: myNotificationKeys.all }),
  });
}

export const adminNoticeKeys = {
  all: ['admin-notices'] as const,
  list: (params: AdminNoticeParams) => [...adminNoticeKeys.all, 'list', params] as const,
  kinds: ['admin-notices', 'kinds'] as const,
  deliveries: (id: string) => [...adminNoticeKeys.all, 'deliveries', id] as const,
};

export const useAdminNotices = (api: NotificationsAdminApi, params: AdminNoticeParams = {}) =>
  useQuery({ queryKey: adminNoticeKeys.list(params), queryFn: () => api.notices(params), placeholderData: (prev) => prev });
export const useRequestKinds = (api: NotificationsAdminApi) => useQuery({ queryKey: adminNoticeKeys.kinds, queryFn: api.kinds, staleTime: 5 * 60_000 });
/** A notice's deliveries; refreshed while any is still pending. */
export const useNoticeDeliveries = (api: NotificationsAdminApi, id: string | undefined) =>
  useQuery({
    queryKey: adminNoticeKeys.deliveries(id ?? ''),
    queryFn: () => api.deliveries(id ?? ''),
    enabled: !!id,
    refetchInterval: (query) => (query.state.data?.some((delivery) => delivery.state === 'Pending') ? 5000 : false),
  });

/** Logging a request refreshes the notice list and the bell. */
export function useLogRequest(api: NotificationsAdminApi) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: api.logRequest,
    meta: { notifyOnError: false },
    onSuccess: async () => { await Promise.all([adminNoticeKeys.all, myNotificationKeys.all].map((queryKey) => queryClient.invalidateQueries({ queryKey }))); },
  });
}
