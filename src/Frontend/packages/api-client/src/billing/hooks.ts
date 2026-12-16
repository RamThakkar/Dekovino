import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { PageParams } from '../paging';
import type { BillingApi } from './api';
import type { BillingQueueFilter, InvoiceKind, PaymentStatus } from './schemas';

export const billingKeys = {
  all: ['billing'] as const,
  packages: (params: object) => [...billingKeys.all, 'packages', params] as const,
  payments: (params: object) => [...billingKeys.all, 'payments', params] as const,
  queue: (params: object) => [...billingKeys.all, 'queue', params] as const,
  paymentSummary: ['billing', 'payment-summary'] as const,
  invoices: (params: object) => [...billingKeys.all, 'invoices', params] as const,
};

export const usePackages = (api: BillingApi, params: { search?: string; isActive?: boolean } & PageParams = {}) =>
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

export const usePayments = (api: BillingApi, params: { status?: PaymentStatus; purpose?: string; search?: string } & PageParams = {}) =>
  useQuery({ queryKey: billingKeys.payments(params), queryFn: () => api.payments(params), placeholderData: (prev) => prev });
/** Paid payments counted and summed by the API (not limited to one page). */
export const usePaymentSummary = (api: BillingApi) => useQuery({ queryKey: billingKeys.paymentSummary, queryFn: api.paymentSummary });
export const useBillingQueue = (api: BillingApi, params: { filter?: BillingQueueFilter; search?: string } & PageParams = {}) =>
  useQuery({ queryKey: billingKeys.queue(params), queryFn: () => api.queue(params), placeholderData: (prev) => prev });
/** relatedIds: comma-separated order ids, for the invoices of one page of orders. */
export const useInvoices = (api: BillingApi, { enabled = true, ...params }: { search?: string; kind?: InvoiceKind; month?: string; relatedIds?: string; enabled?: boolean } & PageParams = {}) =>
  useQuery({ queryKey: billingKeys.invoices(params), queryFn: () => api.invoices(params), placeholderData: (prev) => prev, enabled });
