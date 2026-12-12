import type { HttpClient } from '../http';
import type { PageParams } from '../paging';
import {
  deliveryItemSchema, jobsSchema, pagedActivitySchema, pagedSystemEventsSchema, setupItemSchema, testEmailResultSchema, deliverySchema, deliverySummarySchema, noticeSchema, pagedDeliveryItemsSchema, systemHealthSchema, pagedNoticesSchema, requestKindOptionSchema,
  type ActivityParams, type AdminNoticeParams, type Delivery, type DeliveryListParams, type LogRequestInput, type Notice, type PagedNotices, type SearchMyNotificationsParams,
} from './schemas';

/** The signed-in user's own notifications (any app). */
export function createMyNotificationsApi(http: HttpClient) {
  return {
    async search(params: SearchMyNotificationsParams = {}): Promise<PagedNotices> {
      return pagedNoticesSchema.parse(await http.get<unknown>('/api/me/notifications', { query: { ...params } }));
    },
    async acknowledge(id: string): Promise<Notice> {
      return noticeSchema.parse(await http.post<unknown>(`/api/me/notifications/${encodeURIComponent(id)}/acknowledge`));
    },
  };
}
export type MyNotificationsApi = ReturnType<typeof createMyNotificationsApi>;

/** Super Admin notifications: every notice sent, its deliveries, and logging a request. */
export function createNotificationsAdminApi(http: HttpClient) {
  return {
    notices: async (params: AdminNoticeParams = {}) => pagedNoticesSchema.parse(await http.get<unknown>('/api/notifications', { query: { pageSize: 100, ...params } })),
    kinds: async () => requestKindOptionSchema.array().parse(await http.get<unknown>('/api/notifications/kinds')),
    logRequest: async (input: LogRequestInput): Promise<Notice> => noticeSchema.parse(await http.post<unknown>('/api/notifications/requests', input)),
    /** The status board: the platform's readiness checks. */
    health: async () => systemHealthSchema.parse(await http.get<unknown>('/api/system/health')),
    deliverySummary: async () => deliverySummarySchema.parse(await http.get<unknown>('/api/notifications/deliveries/summary')),
    deliveryList: async (params: DeliveryListParams = {}) => pagedDeliveryItemsSchema.parse(await http.get<unknown>('/api/notifications/deliveries', { query: { pageSize: 20, ...params } })),
    retryDelivery: async (id: string) => deliveryItemSchema.parse(await http.post<unknown>(`/api/notifications/deliveries/${encodeURIComponent(id)}/retry`)),
    jobs: async () => jobsSchema.parse(await http.get<unknown>('/api/system/jobs')),
    setup: async () => setupItemSchema.array().parse(await http.get<unknown>('/api/system/setup')),
    sendTestEmail: async () => testEmailResultSchema.parse(await http.post<unknown>('/api/system/test-email')),
    activity: async (params: ActivityParams = {}) => pagedActivitySchema.parse(await http.get<unknown>('/api/system/activity', { query: { pageSize: 20, ...params } })),
    securityEvents: async (params: PageParams = {}) => pagedSystemEventsSchema.parse(await http.get<unknown>('/api/system/security-events', { query: { pageSize: 20, ...params } })),
    clientErrors: async (params: PageParams = {}) => pagedSystemEventsSchema.parse(await http.get<unknown>('/api/system/client-errors', { query: { pageSize: 20, ...params } })),
    alerts: async (params: PageParams = {}) => pagedSystemEventsSchema.parse(await http.get<unknown>('/api/system/alerts', { query: { pageSize: 20, ...params } })),
    deliveries: async (id: string): Promise<Delivery[]> => deliverySchema.array().parse(await http.get<unknown>(`/api/notifications/${encodeURIComponent(id)}/deliveries`)),
  };
}
export type NotificationsAdminApi = ReturnType<typeof createNotificationsAdminApi>;
