import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { BillingApi } from './api';
import type { BillingQueueFilter, PaymentStatus } from './schemas';

export const billingKeys = {
  all: ['billing'] as const,
  packages: (params: object) => [...billingKeys.all, 'packages', params] as const,
  payments: (params: object) => [...billingKeys.all, 'payments', params] as const,
  queue: (params: object) => [...billingKeys.all, 'queue', params] as const,
};

export const usePackages = (api: BillingApi, params: { search?: string; isActive?: boolean } = {}) =>
  useQuery({ queryKey: billingKeys.packages(params), queryFn: () => api.packages(params), placeholderData: (prev) => prev });

/** A package change refreshes the package lists. Forms show their own errors. */
export function useBillingMutation<TInput, TResult>(fn: (input: TInput) => Promise<TResult>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    meta: { notifyOnError: false },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: billingKeys.all }); },
  });
}

export const usePayments = (api: BillingApi, params: { status?: PaymentStatus; purpose?: string; search?: string } = {}) =>
  useQuery({ queryKey: billingKeys.payments(params), queryFn: () => api.payments(params), placeholderData: (prev) => prev });
export const useBillingQueue = (api: BillingApi, params: { filter?: BillingQueueFilter; search?: string } = {}) =>
  useQuery({ queryKey: billingKeys.queue(params), queryFn: () => api.queue(params), placeholderData: (prev) => prev });
