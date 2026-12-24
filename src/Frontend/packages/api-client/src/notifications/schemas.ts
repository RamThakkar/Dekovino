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
  /** How its email / SMS / WhatsApp / app messages went (admin list): None = shown in the app only. */
  deliveryState: z.enum(['None', 'Waiting', 'Sent', 'Failed']).default('None'),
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

const channelEnum = z.enum(['Email', 'Sms', 'WhatsApp', 'Push']);

/** ChannelCountsDto: messages of one channel by outcome. */
export const channelCountsSchema = z.object({ channel: channelEnum, pending: z.number(), sent: z.number(), failed: z.number() });
export type ChannelCounts = z.infer<typeof channelCountsSchema>;

/** DeliverySummaryDto: the "did it go out?" overview. */
export const deliverySummarySchema = z.object({
  last24Hours: channelCountsSchema.array(),
  last7Days: channelCountsSchema.array(),
  overdue: z.number(),
  oldestOverdueSinceUtc: z.string().nullable(),
  generatedAtUtc: z.string(),
});
export type DeliverySummary = z.infer<typeof deliverySummarySchema>;

/** DeliveryItemDto: one message in the monitor (admins only; a long push token is shortened by the API). */
export const deliveryItemSchema = z.object({
  id: z.guid(),
  noticeId: z.guid(),
  channel: channelEnum,
  address: z.string(),
  state: z.enum(['Pending', 'Sent', 'Failed']),
  attempts: z.number(),
  template: z.string().nullable(),
  lastError: z.string().nullable(),
  createdAtUtc: z.string(),
  nextAttemptAtUtc: z.string(),
  completedAtUtc: z.string().nullable(),
});
export type DeliveryItem = z.infer<typeof deliveryItemSchema>;
export const pagedDeliveryItemsSchema = pagedSchema(deliveryItemSchema);

export interface DeliveryListParams extends PageParams {
  state?: DeliveryItem['state'];
  channel?: DeliveryItem['channel'];
  overdueOnly?: boolean;
}

/** SystemHealthDto: the platform's readiness checks. */
export const systemHealthSchema = z.object({
  status: z.enum(['Healthy', 'Degraded', 'Unhealthy']),
  checkedAtUtc: z.string(),
  checks: z.object({ name: z.string(), status: z.enum(['Healthy', 'Degraded', 'Unhealthy']), durationMs: z.number() }).array(),
});
export type SystemHealth = z.infer<typeof systemHealthSchema>;

/** JobsDto: the background worker's heartbeat, job counts and latest failures. */
export const jobsSchema = z.object({
  available: z.boolean(),
  problem: z.string().nullable(),
  servers: z.object({ name: z.string(), lastHeartbeatUtc: z.string() }).array(),
  succeeded: z.number(),
  failed: z.number(),
  processing: z.number(),
  scheduled: z.number(),
  enqueued: z.number(),
  recentFailures: z.object({ id: z.number(), job: z.string(), createdAtUtc: z.string(), reason: z.string().nullable() }).array(),
  lastWorkerHeartbeatUtc: z.string().nullable(),
});
export type Jobs = z.infer<typeof jobsSchema>;

/** SetupItemDto: one line of the "is it configured?" checklist. */
export const setupItemSchema = z.object({ group: z.string(), name: z.string(), state: z.enum(['Ok', 'Info', 'Warning', 'Problem']), detail: z.string() });
export type SetupItem = z.infer<typeof setupItemSchema>;

export const testEmailResultSchema = z.object({ willSendEmail: z.boolean(), message: z.string(), noticeId: z.guid() });

/** SystemEventDto: a saved security event, browser error or alert. */
export const systemEventSchema = z.object({
  id: z.number(), kind: z.string(), severity: z.string(), eventId: z.number().nullable(), message: z.string(), source: z.string().nullable(), occurredAtUtc: z.string(),
});
export type SystemEvent = z.infer<typeof systemEventSchema>;
export const pagedSystemEventsSchema = pagedSchema(systemEventSchema);

/** ActivityDto: one change (who, what, when, which fields). */
export const activitySchema = z.object({
  id: z.number(), area: z.string(), userId: z.string(), action: z.string(), entity: z.string(), entityId: z.string().nullable(),
  occurredAtUtc: z.string(), changed: z.string().array(), correlationId: z.string().nullable(),
  entityLabel: z.string().nullable().optional(), userName: z.string().nullable().optional(), userRole: z.string().nullable().optional(), userContact: z.string().nullable().optional(),
});
export type SystemActivity = z.infer<typeof activitySchema>;
export const pagedActivitySchema = pagedSchema(activitySchema);

export interface ActivityParams extends PageParams {
  user?: string;
  entity?: string;
  action?: 'Created' | 'Updated' | 'Deleted';
  from?: string;
  to?: string;
}
