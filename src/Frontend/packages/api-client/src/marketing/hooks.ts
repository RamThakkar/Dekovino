import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { MarketingApi } from './api';
import type { PromotionKind, PromotionSearchParams } from './schemas';

export const marketingKeys = {
  all: ['marketing'] as const,
  promotions: (kind: PromotionKind, params: PromotionSearchParams) => [...marketingKeys.all, kind, params] as const,
  promotion: (kind: PromotionKind, id: string) => [...marketingKeys.all, kind, 'one', id] as const,
};

export const usePromotions = (api: MarketingApi, kind: PromotionKind, params: PromotionSearchParams = {}) =>
  useQuery({ queryKey: marketingKeys.promotions(kind, params), queryFn: () => api.promotions(kind, params), placeholderData: (prev) => prev });
export const usePromotion = (api: MarketingApi, kind: PromotionKind, id: string | undefined) =>
  useQuery({ queryKey: marketingKeys.promotion(kind, id ?? ''), queryFn: () => api.getPromotion(kind, id ?? ''), enabled: !!id });

/** A promotion change refreshes the promotion lists. Forms show their own errors. */
export function useMarketingMutation<TInput, TResult>(fn: (input: TInput) => Promise<TResult>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    meta: { notifyOnError: false },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: marketingKeys.all }); },
  });
}
