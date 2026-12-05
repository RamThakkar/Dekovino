import type { HttpClient } from '../http';
import { noticeSchema, pagedNoticesSchema, type Notice, type PagedNotices, type SearchMyNotificationsParams } from './schemas';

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
