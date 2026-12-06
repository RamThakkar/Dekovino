import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { BillingApi } from './api';

export const billingKeys = {
  all: ['billing'] as const,
  packages: (params: object) => [...billingKeys.all, 'packages', params] as const,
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
