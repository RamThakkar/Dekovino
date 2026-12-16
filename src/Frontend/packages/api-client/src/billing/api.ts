import type { HttpClient } from '../http';
import { pagedSchema, type PageParams } from '../paging';
import { pagedOrdersSchema } from '../client/schemas';
import {
  invoiceSchema, packageSchema, paymentSchema, paymentSummarySchema, type BillingQueueFilter, type InvoiceKind, type Package, type PackageInput,
  type PaymentStatus,
} from './schemas';

const pagedPackages = pagedSchema(packageSchema);
const pagedPayments = pagedSchema(paymentSchema);
export const pagedInvoices = pagedSchema(invoiceSchema);
const base = '/api/billing/packages';
const one = (id: string) => `${base}/${encodeURIComponent(id)}`;

/** Package prices, online payments and the order billing queue (Super Admin). */
export function createBillingApi(http: HttpClient) {
  return {
    packages: async (params: { search?: string; isActive?: boolean } & PageParams = {}) =>
      pagedPackages.parse(await http.get<unknown>(base, { query: { pageSize: 100, ...params } })),
    createPackage: async (input: PackageInput): Promise<Package> => packageSchema.parse(await http.post<unknown>(base, input)),
    updatePackage: async (id: string, input: PackageInput): Promise<Package> => packageSchema.parse(await http.put<unknown>(one(id), input)),
    removePackage: (id: string) => http.delete<void>(one(id)),
    payments: async (params: { status?: PaymentStatus; purpose?: string; search?: string } & PageParams = {}) =>
      pagedPayments.parse(await http.get<unknown>('/api/billing/payments', { query: { pageSize: 100, ...params } })),
    paymentSummary: async () => paymentSummarySchema.parse(await http.get<unknown>('/api/billing/payments/summary')),
    invoices: async (params: { search?: string; kind?: InvoiceKind; month?: string; relatedIds?: string } & PageParams = {}) =>
      pagedInvoices.parse(await http.get<unknown>('/api/billing/invoices', { query: { pageSize: 100, ...params } })),
    invoicePdf: (id: string) => http.getBlob(`/api/billing/invoices/${encodeURIComponent(id)}/pdf`),
    /** One month's invoices (yyyy-MM) as CSV for the accountant. */
    exportInvoices: (month: string) => http.getBlob('/api/billing/invoices/export', { query: { month } }),
    queue: async (params: { filter?: BillingQueueFilter; search?: string } & PageParams = {}) =>
      pagedOrdersSchema.parse(await http.get<unknown>('/api/billing/queue', { query: { pageSize: 100, ...params } })),
  };
}
export type BillingApi = ReturnType<typeof createBillingApi>;
