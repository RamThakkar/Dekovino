import { useMutation, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import type { MyNotificationsApi, NotificationsAdminApi } from './api';
import type { PageParams } from '../paging';
import type { ActivityParams, AdminNoticeParams, DeliveryListParams, PagedNotices, SearchMyNotificationsParams } from './schemas';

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

/** Marks every unread notification as read (the API has no bulk call, so it goes through them in small groups). */
export function useAcknowledgeAllNotifications(api: MyNotificationsApi) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      let done = 0;
      for (let round = 0; round < 20; round++) {
        const page = await api.search({ pendingOnly: true, pageSize: 100 });
        if (!page.items.length) break;
        for (let i = 0; i < page.items.length; i += 5) {
          await Promise.all(page.items.slice(i, i + 5).map((notice) => api.acknowledge(notice.id)));
        }
        done += page.items.length;
      }
      return done;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: myNotificationKeys.all }),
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

export const systemKeys = {
  all: ['system-status'] as const,
  health: ['system-status', 'health'] as const,
  summary: ['system-status', 'summary'] as const,
  list: (params: DeliveryListParams) => ['system-status', 'deliveries', params] as const,
};

/** The status board; refreshed every 30 seconds while the page is open. */
export const useSystemHealth = (api: NotificationsAdminApi) =>
  useQuery({ queryKey: systemKeys.health, queryFn: api.health, refetchInterval: 30_000, refetchIntervalInBackground: false });
export const useDeliverySummary = (api: NotificationsAdminApi) =>
  useQuery({ queryKey: systemKeys.summary, queryFn: api.deliverySummary, refetchInterval: 30_000, refetchIntervalInBackground: false });
export const useDeliveryList = (api: NotificationsAdminApi, params: DeliveryListParams = {}) =>
  useQuery({ queryKey: systemKeys.list(params), queryFn: () => api.deliveryList(params), placeholderData: (prev) => prev, refetchInterval: 30_000, refetchIntervalInBackground: false });

/** Retry puts a failed message back in the queue and refreshes the monitor. */
export function useRetryDelivery(api: NotificationsAdminApi) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.retryDelivery(id),
    meta: { notifyOnError: false },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: systemKeys.all }),
  });
}

const slow = { refetchInterval: 60_000, refetchIntervalInBackground: false } as const;
export const useSystemJobs = (api: NotificationsAdminApi) => useQuery({ queryKey: [...systemKeys.all, 'jobs'], queryFn: api.jobs, ...slow });
export const useSystemSetup = (api: NotificationsAdminApi) => useQuery({ queryKey: [...systemKeys.all, 'setup'], queryFn: api.setup, staleTime: 60_000 });
export const useSystemActivity = (api: NotificationsAdminApi, params: ActivityParams = {}) =>
  useQuery({ queryKey: [...systemKeys.all, 'activity', params], queryFn: () => api.activity(params), placeholderData: (prev) => prev });
export const useSecurityEvents = (api: NotificationsAdminApi, params: PageParams = {}) =>
  useQuery({ queryKey: [...systemKeys.all, 'security', params], queryFn: () => api.securityEvents(params), placeholderData: (prev) => prev, ...slow });
export const useClientErrors = (api: NotificationsAdminApi, params: PageParams = {}) =>
  useQuery({ queryKey: [...systemKeys.all, 'client-errors', params], queryFn: () => api.clientErrors(params), placeholderData: (prev) => prev, ...slow });
export const useSystemAlerts = (api: NotificationsAdminApi, params: PageParams = {}) =>
  useQuery({ queryKey: [...systemKeys.all, 'alerts', params], queryFn: () => api.alerts(params), placeholderData: (prev) => prev, ...slow });

/** "Send a test email": queued through the normal delivery path; the Messages list then shows the result. */
export function useSendTestEmail(api: NotificationsAdminApi) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: api.sendTestEmail,
    meta: { notifyOnError: false },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: systemKeys.all }),
  });
}
