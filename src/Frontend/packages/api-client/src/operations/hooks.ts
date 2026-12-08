import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { overviewKeys } from '../overview/hooks';
import type { OperationsApi } from './api';
import type { AdminDesignParams, AdminEnquiryParams, AdminOrderParams } from './schemas';

export const operationsKeys = {
  all: ['operations'] as const,
  orders: (p: AdminOrderParams) => [...operationsKeys.all, 'orders', p] as const,
  order: (id: string) => [...operationsKeys.all, 'order', id] as const,
  enquiries: (p: AdminEnquiryParams) => [...operationsKeys.all, 'enquiries', p] as const,
  enquiry: (id: string) => [...operationsKeys.all, 'enquiry', id] as const,
  designs: (p: AdminDesignParams) => [...operationsKeys.all, 'designs', p] as const,
  design: (id: string) => [...operationsKeys.all, 'design', id] as const,
};

const listed = { placeholderData: <T,>(prev: T) => prev };
export const useAdminOrders = (api: OperationsApi, p: AdminOrderParams = {}) => useQuery({ queryKey: operationsKeys.orders(p), queryFn: () => api.orders(p), ...listed });
export const useAdminOrder = (api: OperationsApi, id: string | undefined) => useQuery({ queryKey: operationsKeys.order(id ?? ''), queryFn: () => api.getOrder(id ?? ''), enabled: !!id });
export const useAdminEnquiries = (api: OperationsApi, p: AdminEnquiryParams = {}) => useQuery({ queryKey: operationsKeys.enquiries(p), queryFn: () => api.enquiries(p), ...listed });
export const useAdminEnquiry = (api: OperationsApi, id: string | undefined) => useQuery({ queryKey: operationsKeys.enquiry(id ?? ''), queryFn: () => api.getEnquiry(id ?? ''), enabled: !!id });
export const useAdminDesigns = (api: OperationsApi, p: AdminDesignParams = {}) => useQuery({ queryKey: operationsKeys.designs(p), queryFn: () => api.designRequests(p), ...listed });
export const useAdminDesign = (api: OperationsApi, id: string | undefined) => useQuery({ queryKey: operationsKeys.design(id ?? ''), queryFn: () => api.getDesignRequest(id ?? ''), enabled: !!id });

/** A change to an order, enquiry or design request refreshes the queues and the overview counts. */
export function useOperationsMutation<TInput, TResult>(fn: (input: TInput) => Promise<TResult>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    meta: { notifyOnError: false },
    onSuccess: async () => { await Promise.all([operationsKeys.all, overviewKeys.all].map((queryKey) => queryClient.invalidateQueries({ queryKey }))); },
  });
}
