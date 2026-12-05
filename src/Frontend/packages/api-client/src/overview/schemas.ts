import { z } from 'zod';

/** Schemas mirroring OverviewDto (BuildingBlocks.Api/Overview). */

export const overviewMetricSchema = z.object({
  /** Stable key, e.g. `orders-awaiting`; the order comes from the Overview:Metrics setting. */
  key: z.string(),
  label: z.string(),
  value: z.number(),
});
export type OverviewMetric = z.infer<typeof overviewMetricSchema>;

export const attentionItemSchema = z.object({
  /** What the item is, e.g. `order`, `enquiry`, `design-request`. */
  kind: z.string(),
  id: z.string().uuid(),
  code: z.string(),
  title: z.string(),
  reason: z.string(),
  sinceUtc: z.string(),
});
export type AttentionItem = z.infer<typeof attentionItemSchema>;

export const overviewSchema = z.object({
  metrics: z.array(overviewMetricSchema),
  attention: z.array(attentionItemSchema),
});
export type Overview = z.infer<typeof overviewSchema>;
