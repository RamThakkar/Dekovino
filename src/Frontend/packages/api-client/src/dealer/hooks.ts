import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { myNotificationKeys } from '../notifications/hooks';
import { overviewKeys } from '../overview/hooks';
import type { DealerPortalApi } from './api';
import type { ConfirmDealerOrderInput, DealerOrderStage } from './schemas';

export const dealerKeys = {
  all: ['dealer'] as const,
  profile: ['dealer', 'profile'] as const,
  orders: (stage: DealerOrderStage, search: string) => [...dealerKeys.all, 'orders', stage, search] as const,
  order: (id: string) => [...dealerKeys.all, 'order', id] as const,
};

export const useDealerProfile = (api: DealerPortalApi) => useQuery({ queryKey: dealerKeys.profile, queryFn: api.profile });
export const useDealerOrders = (api: DealerPortalApi, stage: DealerOrderStage, search = '') =>
  useQuery({ queryKey: dealerKeys.orders(stage, search), queryFn: () => api.orders(stage, search || undefined), placeholderData: (prev) => prev });
export const useDealerOrder = (api: DealerPortalApi, id: string | undefined) =>
  useQuery({ queryKey: dealerKeys.order(id ?? ''), queryFn: () => api.order(id ?? ''), enabled: !!id });

/**
 * The dealer's changes: activate a brand, confirm an order, deliver today, attach the
 * challan. Each refreshes the dealer's lists, the overview counts and the bell. Forms show
 * their own errors.
 */
export function useDealerActions(api: DealerPortalApi) {
  const queryClient = useQueryClient();
  const onSuccess = async () => {
    await Promise.all([dealerKeys.all, overviewKeys.all, myNotificationKeys.all].map((queryKey) => queryClient.invalidateQueries({ queryKey })));
  };
  const options = { meta: { notifyOnError: false }, onSuccess };
  return {
    setBrandActive: useMutation({ mutationFn: ({ brandId, active }: { brandId: string; active: boolean }) => api.setBrandActive(brandId, active), ...options }),
    confirm: useMutation({ mutationFn: ({ id, ...input }: ConfirmDealerOrderInput & { id: string }) => api.confirm(id, input), ...options }),
    deliveryToday: useMutation({ mutationFn: (id: string) => api.deliveryToday(id), ...options }),
    uploadChallan: useMutation({ mutationFn: ({ id, uploadKey }: { id: string; uploadKey: string }) => api.uploadChallan(id, uploadKey), ...options }),
  };
}
