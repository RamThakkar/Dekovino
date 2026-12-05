import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { overviewKeys } from '../overview/hooks';
import type { PartnersApi } from './api';
import type { PartnerSearchParams } from './schemas';

export const partnerKeys = {
  all: ['partners'] as const,
  clients: (p: PartnerSearchParams) => [...partnerKeys.all, 'clients', p] as const,
  client: (id: string) => [...partnerKeys.all, 'client', id] as const,
  dealers: (clientId: string, p: PartnerSearchParams) => [...partnerKeys.all, 'dealers', clientId, p] as const,
  dealer: (id: string) => [...partnerKeys.all, 'dealer', id] as const,
};

export const useClients = (api: PartnersApi, p: PartnerSearchParams = {}) =>
  useQuery({ queryKey: partnerKeys.clients(p), queryFn: () => api.searchClients(p), placeholderData: (prev) => prev });
export const useClient = (api: PartnersApi, id: string | undefined) =>
  useQuery({ queryKey: partnerKeys.client(id ?? ''), queryFn: () => api.getClient(id ?? ''), enabled: !!id });
export const useDealers = (api: PartnersApi, clientId: string | undefined, p: PartnerSearchParams = {}) =>
  useQuery({ queryKey: partnerKeys.dealers(clientId ?? '', p), queryFn: () => api.searchDealers(clientId ?? '', p), enabled: !!clientId, placeholderData: (prev) => prev });
export const useDealer = (api: PartnersApi, id: string | undefined) =>
  useQuery({ queryKey: partnerKeys.dealer(id ?? ''), queryFn: () => api.getDealer(id ?? ''), enabled: !!id });

/**
 * Any change to a client or dealer refreshes every partner list and the overview counts.
 * Forms show their own errors, so these don't raise the app-wide error notice.
 */
export function usePartnerMutation<TInput, TResult>(fn: (input: TInput) => Promise<TResult>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    meta: { notifyOnError: false },
    onSuccess: async () => {
      await Promise.all([partnerKeys.all, overviewKeys.all, ['catalogue']].map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    },
  });
}
