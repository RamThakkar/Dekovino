import { z } from 'zod';
import { pagedSchema, type PageParams } from '../paging';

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

export type RecipientKind = Notice['recipient'];

/** RequestKindDto: a kind of request the admin can log (a follow-up, an escalation, ...). */
export const requestKindOptionSchema = z.object({ key: z.string(), label: z.string(), recipient: noticeSchema.shape.recipient });
export type RequestKindOption = z.infer<typeof requestKindOptionSchema>;

/** DeliveryDto: one attempt to send a notice by email, SMS, WhatsApp or push. */
export const deliverySchema = z.object({
  id: z.guid(),
  channel: z.enum(['Email', 'Sms', 'WhatsApp', 'Push']),
  address: z.string(),
  state: z.enum(['Pending', 'Sent', 'Failed']),
  attempts: z.number(),
  nextAttemptAtUtc: z.string(),
  provider: z.string().nullable(),
  providerMessageId: z.string().nullable(),
  lastError: z.string().nullable(),
  createdAtUtc: z.string(),
  completedAtUtc: z.string().nullable(),
});
export type Delivery = z.infer<typeof deliverySchema>;

export interface AdminNoticeParams extends PageParams {
  recipient?: RecipientKind;
  kind?: string;
  search?: string;
}

/** LogRequest: the admin records a request and the platform notifies the recipient. */
export interface LogRequestInput {
  kind: string;
  subject: string;
  recipientName: string | null;
  note: string | null;
  relatedType: string | null;
  relatedId: string | null;
  clientId: string | null;
}
