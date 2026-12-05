import { z } from 'zod';
import { pagedSchema } from '../paging';

/** Mirrors NoticeDto (Notifications). */
export const noticeSchema = z.object({
  id: z.guid(),
  kind: z.string(),
  kindLabel: z.string(),
  recipient: z.enum(['Admin', 'Client', 'Dealer', 'Designer', 'Customer']),
  recipientName: z.string().nullable(),
  subject: z.string(),
  relatedType: z.string().nullable(),
  relatedId: z.guid().nullable(),
  clientId: z.guid().nullable(),
  text: z.string(),
  delivery: z.enum(['Logged', 'Queued']),
  loggedBy: z.string().nullable(),
  createdAtUtc: z.string(),
  acknowledgedAtUtc: z.string().nullable(),
});
export type Notice = z.infer<typeof noticeSchema>;

export const pagedNoticesSchema = pagedSchema(noticeSchema);
export type PagedNotices = z.infer<typeof pagedNoticesSchema>;

export interface SearchMyNotificationsParams {
  /** Unread (not acknowledged) only. */
  pendingOnly?: boolean;
  pageNumber?: number;
  pageSize?: number;
}
