import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LIVE_NOTICE_REFRESH } from '../notifications/hooks';
import { overviewKeys } from '../overview/hooks';
import type { ClientPortalApi } from './api';
import type { ClientDealersParams, ClientEnquiriesParams, ClientListParams, ClientOrdersParams, OrderStatus } from './schemas';

export const clientKeys = {
  all: ['client'] as const,
  profile: () => [...clientKeys.all, 'profile'] as const,
  brands: (p: ClientListParams) => [...clientKeys.all, 'brands', p] as const,
  dealers: (p: ClientDealersParams) => [...clientKeys.all, 'dealers', p] as const,
  dealer: (id: string) => [...clientKeys.all, 'dealer', id] as const,
  enquiries: (p: ClientEnquiriesParams) => [...clientKeys.all, 'enquiries', p] as const,
  enquiry: (id: string) => [...clientKeys.all, 'enquiry', id] as const,
  orders: (p: ClientOrdersParams) => [...clientKeys.all, 'orders', p] as const,
  order: (id: string) => [...clientKeys.all, 'order', id] as const,
  notifications: (p: object) => [...clientKeys.all, 'notifications', p] as const,
  requestKinds: () => [...clientKeys.all, 'request-kinds'] as const,
};

export const useClientProfile = (api: ClientPortalApi) => useQuery({ queryKey: clientKeys.profile(), queryFn: () => api.profile() });
export const useClientBrands = (api: ClientPortalApi, p: ClientListParams = {}) =>
  useQuery({ queryKey: clientKeys.brands(p), queryFn: () => api.brands(p) });
export const useClientDealers = (api: ClientPortalApi, p: ClientDealersParams = {}) =>
  useQuery({ queryKey: clientKeys.dealers(p), queryFn: () => api.dealers(p), placeholderData: (prev) => prev });
export const useClientDealer = (api: ClientPortalApi, id: string | undefined) =>
  useQuery({ queryKey: clientKeys.dealer(id ?? ''), queryFn: () => api.dealer(id ?? ''), enabled: !!id });
export const useClientEnquiries = (api: ClientPortalApi, p: ClientEnquiriesParams = {}) =>
  useQuery({ queryKey: clientKeys.enquiries(p), queryFn: () => api.enquiries(p), placeholderData: (prev) => prev });
export const useClientEnquiry = (api: ClientPortalApi, id: string | undefined) =>
  useQuery({ queryKey: clientKeys.enquiry(id ?? ''), queryFn: () => api.enquiry(id ?? ''), enabled: !!id });
export const useClientOrders = (api: ClientPortalApi, p: ClientOrdersParams = {}) =>
  useQuery({ queryKey: clientKeys.orders(p), queryFn: () => api.orders(p), placeholderData: (prev) => prev });
export const useClientOrder = (api: ClientPortalApi, id: string | undefined) =>
  useQuery({ queryKey: clientKeys.order(id ?? ''), queryFn: () => api.order(id ?? ''), enabled: !!id });
export const useClientNotifications = (api: ClientPortalApi, p: { pendingOnly?: boolean; pageNumber?: number; pageSize?: number } = {}) =>
  useQuery({ queryKey: clientKeys.notifications(p), queryFn: () => api.notifications(p), placeholderData: (prev) => prev });
/** The company's newest unread notifications and how many are unread, refreshed while the app is open. */
export function useClientUnreadNotifications(api: ClientPortalApi) {
  const params = { pendingOnly: true, pageSize: 5 };
  const query = useQuery({ queryKey: clientKeys.notifications(params), queryFn: () => api.notifications(params), placeholderData: (prev) => prev, ...LIVE_NOTICE_REFRESH });
  return { count: query.data?.totalCount ?? 0, items: query.data?.items ?? [], ready: query.isSuccess };
}
export const useClientRequestKinds = (api: ClientPortalApi) =>
  useQuery({ queryKey: clientKeys.requestKinds(), queryFn: () => api.requestKinds(), staleTime: 10 * 60_000 });

/**
 * The client portal's changes. Each one refreshes every client list and the overview
 * counts, since a change to one record moves the company's numbers.
 */
export function useClientActions(api: ClientPortalApi) {
  const queryClient = useQueryClient();
  const onSuccess = async (): Promise<void> => {
    await Promise.all([clientKeys.all, overviewKeys.all].map((queryKey) => queryClient.invalidateQueries({ queryKey })));
  };
  return {
    remindDealer: useMutation({ mutationFn: (id: string) => api.remindDealer(id), onSuccess }),
    replyEnquiry: useMutation({ mutationFn: ({ id, answer }: { id: string; answer: string }) => api.replyEnquiry(id, answer), onSuccess }),
    reviewEnquiry: useMutation({ mutationFn: (id: string) => api.reviewEnquiry(id), onSuccess }),
    closeEnquiry: useMutation({ mutationFn: (id: string) => api.closeEnquiry(id), onSuccess }),
    remindOrderDealer: useMutation({ mutationFn: (id: string) => api.remindOrderDealer(id), onSuccess }),
    confirmDirectOrder: useMutation({
      mutationFn: ({ id, ...input }: { id: string; quantity: number; deliveryDays: number; total?: number }) =>
        api.confirmDirectOrder(id, input),
      onSuccess,
    }),
    fulfilDirectOrder: useMutation({ mutationFn: ({ id, status }: { id: string; status: OrderStatus }) => api.fulfilDirectOrder(id, status), onSuccess }),
    acknowledgeNotification: useMutation({ mutationFn: (id: string) => api.acknowledgeNotification(id), onSuccess }),
    sendRequest: useMutation({ mutationFn: ({ kind, note }: { kind: string; note?: string }) => api.sendRequest(kind, note), onSuccess }),
  };
}
