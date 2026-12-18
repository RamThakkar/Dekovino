import { z } from 'zod';
import { pagedSchema } from '../paging';

/** Mirrors DesignRequestStatus (Engagement). */
export const designRequestStatusSchema = z.enum(['New', 'Assigned', 'InProgress', 'Delivered', 'Cancelled']);
export type DesignRequestStatus = z.infer<typeof designRequestStatusSchema>;

/** Mirrors DesignRequestDto. Image URLs are short-lived links, present only for callers allowed to see the image. */
/** A changeable area the designer marked on the customer's room photo (fractions of the photo). */
export const hotspotSchema = z.object({
  id: z.string(),
  name: z.string(),
  points: z.array(z.object({ x: z.number(), y: z.number() })),
  suggestedProductIds: z.array(z.guid()),
  pickProductId: z.guid().nullable(),
  /** What kind of surface it is ("Upper cabinet"), any text the designer types; optional. */
  surfaceType: z.string().nullish(),
  /** An angled surface: its four real corners (top-left, top-right, bottom-right, bottom-left), as fractions of the photo. */
  plane: z.array(z.object({ x: z.number(), y: z.number() })).nullish(),
  /** The surface's real size in cm, so the design shows at true scale. */
  realWidthCm: z.number().nullish(),
  realHeightCm: z.number().nullish(),
  /** How wide one copy of the design is in real life (cm), and how it is turned (0, 90, 180, 270). */
  textureWidthCm: z.number().nullish(),
  textureRotation: z.number().nullish(),
  /** Areas inside the outline that stay as the photo (a clock, a socket): each a list of points. */
  holes: z.array(z.array(z.object({ x: z.number(), y: z.number() }))).nullish(),
});
export type Hotspot = z.infer<typeof hotspotSchema>;

/** A version of the returned room the customer saved: the design on each hotspot (by hotspot id). */
export const designLookSchema = z.object({ id: z.string(), name: z.string(), assignments: z.record(z.string(), z.guid()), savedAtUtc: z.string() });
export type DesignLook = z.infer<typeof designLookSchema>;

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
  /** The designer and, once returned, the customer see these; others get empty lists. */
  hotspots: z.array(hotspotSchema).default([]),
  looks: z.array(designLookSchema).default([]),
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
