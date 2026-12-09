import { z } from 'zod';
import type { PageParams } from '../paging';
import { discountTypeSchema, type DiscountType } from '../catalogue/schemas';

/** The two kinds share one API shape; the route decides the kind. */
export type PromotionKind = 'promo-codes' | 'discounted-ranges';
export const promotionStateSchema = z.enum(['Active', 'Expired']);
export type PromotionState = z.infer<typeof promotionStateSchema>;

const namedRefSchema = z.object({ id: z.guid(), name: z.string().nullable() });

/** PromotionDto: a promo code or a discounted range for one client's product. */
export const promotionSchema = z.object({
  id: z.guid(),
  code: z.string(),
  kind: z.enum(['PromoCode', 'DiscountedRange']),
  name: z.string(),
  discountType: discountTypeSchema,
  discountValue: z.number(),
  validTill: z.string(),
  condition: z.string().nullable(),
  status: promotionStateSchema,
  client: namedRefSchema,
  category: namedRefSchema,
  brand: namedRefSchema,
  product: namedRefSchema,
  catalogue: namedRefSchema.nullable(),
  updatedAtUtc: z.string(),
});
export type Promotion = z.infer<typeof promotionSchema>;

/** SavePromotionRequest (create and update; the client can't change on update). */
export interface PromotionInput {
  clientId: string;
  name: string;
  discountType: DiscountType;
  discountValue: number;
  validTill: string;
  condition: string | null;
  categoryId: string;
  brandId: string;
  productId: string;
  catalogueId: string | null;
}

export interface PromotionSearchParams extends PageParams {
  search?: string;
  status?: PromotionState;
  clientId?: string;
}
