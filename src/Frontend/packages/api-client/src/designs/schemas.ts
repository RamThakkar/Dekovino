import { z } from 'zod';
import { pagedSchema } from '../paging';

/** Mirrors DesignRequestStatus (Engagement). */
export const designRequestStatusSchema = z.enum(['New', 'Assigned', 'InProgress', 'Delivered', 'Cancelled']);
export type DesignRequestStatus = z.infer<typeof designRequestStatusSchema>;

/** Mirrors DesignRequestDto. Image URLs are short-lived links, present only for callers allowed to see the image. */
export const designRequestSchema = z.object({
  id: z.guid(),
  code: z.string(),
  title: z.string(),
  brief: z.string().nullable(),
  customerName: z.string(),
  customerMobile: z.string().nullable(),
  packageId: z.guid().nullable(),
  // The admin list may not resolve a designer's name; an empty name then.
  designer: z.object({ id: z.guid(), name: z.string().nullable().transform((name) => name ?? ''), employeeId: z.string().nullable().optional() }).nullable(),
  status: designRequestStatusSchema,
  referenceImageUrl: z.string().nullable(),
  raisedAtUtc: z.string(),
  statusChangedAtUtc: z.string(),
  resultImageUrl: z.string().nullable(),
  isReadyToReturn: z.boolean(),
  startedAtUtc: z.string().nullable(),
  deliveredAtUtc: z.string().nullable(),
  hasReferenceImage: z.boolean(),
  hasResultImage: z.boolean(),
});
export type DesignRequest = z.infer<typeof designRequestSchema>;

export const pagedDesignRequestsSchema = pagedSchema(designRequestSchema);
export type PagedDesignRequests = z.infer<typeof pagedDesignRequestsSchema>;

export interface SearchMyDesignRequestsParams {
  status?: DesignRequestStatus;
  openOnly?: boolean;
  oldestFirst?: boolean;
  search?: string;
  pageNumber?: number;
  pageSize?: number;
}

/** Mirrors LoggedNotice (Notifications.Contracts): what a nudge recorded. */
export const loggedNoticeSchema = z.object({
  id: z.guid(),
  kind: z.string(),
  text: z.string(),
  loggedAtUtc: z.string(),
  loggedBy: z.string().nullable(),
});
export type LoggedNotice = z.infer<typeof loggedNoticeSchema>;
