import type { HttpClient } from '../http';
import { pagedSchema } from '../paging';
import { promotionSchema, type Promotion, type PromotionInput, type PromotionKind, type PromotionSearchParams } from './schemas';

const pagedPromotions = pagedSchema(promotionSchema);
const base = (kind: PromotionKind) => `/api/marketing/${kind}`;
const one = (kind: PromotionKind, id: string) => `${base(kind)}/${encodeURIComponent(id)}`;

/** Promo codes and discounted ranges (Super Admin). */
export function createMarketingApi(http: HttpClient) {
  return {
    promotions: async (kind: PromotionKind, params: PromotionSearchParams = {}) =>
      pagedPromotions.parse(await http.get<unknown>(base(kind), { query: { ...params, pageSize: 100 } })),
    getPromotion: async (kind: PromotionKind, id: string): Promise<Promotion> => promotionSchema.parse(await http.get<unknown>(one(kind, id))),
    createPromotion: async (kind: PromotionKind, input: PromotionInput): Promise<Promotion> =>
      promotionSchema.parse(await http.post<unknown>(base(kind), input)),
    updatePromotion: async (kind: PromotionKind, id: string, input: PromotionInput): Promise<Promotion> =>
      promotionSchema.parse(await http.put<unknown>(one(kind, id), input)),
    removePromotion: (kind: PromotionKind, id: string) => http.delete<void>(one(kind, id)),
  };
}
export type MarketingApi = ReturnType<typeof createMarketingApi>;
