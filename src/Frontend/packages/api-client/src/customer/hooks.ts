import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { myNotificationKeys } from '../notifications/hooks';
import type { CustomerApi } from './api';
import type { PageParams } from '../paging';

export const customerKeys = {
  all: ['customer'] as const,
  profile: ['customer', 'profile'] as const,
  wishlist: ['customer', 'wishlist'] as const,
  cart: ['customer', 'cart'] as const,
  orders: ['customer', 'orders'] as const,
  order: (id: string) => ['customer', 'order', id] as const,
  quote: (id: string, code: string) => ['customer', 'quote', id, code] as const,
  enquiries: ['customer', 'enquiries'] as const,
  purchases: ['customer', 'purchases'] as const,
  designs: ['customer', 'designs'] as const,
  invoices: (relatedId: string) => ['customer', 'invoices', relatedId] as const,
  invoicePreferences: ['customer', 'invoice-preferences'] as const,
};

/** The customer's data; only fetched while signed in (`enabled`). */
export const useCustomerProfile = (api: CustomerApi, enabled: boolean) => useQuery({ queryKey: customerKeys.profile, queryFn: api.profile, enabled });
export const useWishlist = (api: CustomerApi, enabled: boolean) => useQuery({ queryKey: customerKeys.wishlist, queryFn: api.wishlist, enabled });
export const useCart = (api: CustomerApi, enabled: boolean) => useQuery({ queryKey: customerKeys.cart, queryFn: api.cart, enabled });
export const useCustomerOrders = (api: CustomerApi, enabled: boolean, page: PageParams = {}) =>
  useQuery({ queryKey: [...customerKeys.orders, 'list', page], queryFn: () => api.orders(page), enabled, placeholderData: (prev) => prev });
export const useCustomerOrder = (api: CustomerApi, id: string | undefined) =>
  useQuery({ queryKey: customerKeys.order(id ?? ''), queryFn: () => api.order(id ?? ''), enabled: !!id });
export const usePaymentQuote = (api: CustomerApi, id: string | undefined, promoCode = '') =>
  useQuery({ queryKey: customerKeys.quote(id ?? '', promoCode), queryFn: () => api.paymentQuote(id ?? '', promoCode || undefined), enabled: !!id, retry: false });
export const useCustomerEnquiries = (api: CustomerApi, enabled: boolean) => useQuery({ queryKey: customerKeys.enquiries, queryFn: api.enquiries, enabled });
export const usePackagePurchases = (api: CustomerApi, enabled: boolean) => useQuery({ queryKey: customerKeys.purchases, queryFn: api.packagePurchases, enabled });
export const useCustomerDesignRequests = (api: CustomerApi, enabled: boolean) => useQuery({ queryKey: customerKeys.designs, queryFn: api.designRequests, enabled });

/** A customer change refreshes the customer's data and the bell. Forms show their own errors. */
export function useCustomerMutation<TInput, TResult>(fn: (input: TInput) => Promise<TResult>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    meta: { notifyOnError: false },
    onSuccess: async () => { await Promise.all([customerKeys.all, myNotificationKeys.all].map((queryKey) => queryClient.invalidateQueries({ queryKey }))); },
  });
}

/** The tax invoice of one order or package purchase (an empty list until it is issued). */
export const useCustomerInvoices = (api: CustomerApi, relatedId: string, enabled = true) =>
  useQuery({ queryKey: customerKeys.invoices(relatedId), queryFn: () => api.invoices({ relatedId, pageSize: 10 }), enabled });
/** The state and business used last time, to fill in the next invoice. */
export const useInvoicePreferences = (api: CustomerApi, enabled: boolean) =>
  useQuery({ queryKey: customerKeys.invoicePreferences, queryFn: api.invoicePreferences, enabled, staleTime: 60_000 });
