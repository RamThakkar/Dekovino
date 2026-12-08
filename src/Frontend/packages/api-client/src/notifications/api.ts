import type { HttpClient } from '../http';
import {
  deliverySchema, noticeSchema, pagedNoticesSchema, requestKindOptionSchema,
  type AdminNoticeParams, type Delivery, type LogRequestInput, type Notice, type PagedNotices, type SearchMyNotificationsParams,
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
    notices: async (params: AdminNoticeParams = {}) => pagedNoticesSchema.parse(await http.get<unknown>('/api/notifications', { query: { ...params, pageSize: 100 } })),
    kinds: async () => requestKindOptionSchema.array().parse(await http.get<unknown>('/api/notifications/kinds')),
    logRequest: async (input: LogRequestInput): Promise<Notice> => noticeSchema.parse(await http.post<unknown>('/api/notifications/requests', input)),
    deliveries: async (id: string): Promise<Delivery[]> => deliverySchema.array().parse(await http.get<unknown>(`/api/notifications/${encodeURIComponent(id)}/deliveries`)),
  };
}
export type NotificationsAdminApi = ReturnType<typeof createNotificationsAdminApi>;
