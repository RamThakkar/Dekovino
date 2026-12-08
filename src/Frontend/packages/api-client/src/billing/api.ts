import type { HttpClient } from '../http';
import { pagedSchema } from '../paging';
import { pagedOrdersSchema } from '../client/schemas';
import { packageSchema, paymentSchema, type BillingQueueFilter, type Package, type PackageInput, type PaymentStatus } from './schemas';

const pagedPackages = pagedSchema(packageSchema);
const pagedPayments = pagedSchema(paymentSchema);
const base = '/api/billing/packages';
const one = (id: string) => `${base}/${encodeURIComponent(id)}`;

/** Package prices, online payments and the order billing queue (Super Admin). */
export function createBillingApi(http: HttpClient) {
  return {
    packages: async (params: { search?: string; isActive?: boolean } = {}) =>
      pagedPackages.parse(await http.get<unknown>(base, { query: { ...params, pageSize: 100 } })),
    createPackage: async (input: PackageInput): Promise<Package> => packageSchema.parse(await http.post<unknown>(base, input)),
    updatePackage: async (id: string, input: PackageInput): Promise<Package> => packageSchema.parse(await http.put<unknown>(one(id), input)),
    removePackage: (id: string) => http.delete<void>(one(id)),
    payments: async (params: { status?: PaymentStatus; purpose?: string; search?: string } = {}) =>
      pagedPayments.parse(await http.get<unknown>('/api/billing/payments', { query: { ...params, pageSize: 100 } })),
    queue: async (params: { filter?: BillingQueueFilter; search?: string } = {}) =>
      pagedOrdersSchema.parse(await http.get<unknown>('/api/billing/queue', { query: { ...params, pageSize: 100 } })),
  };
}
export type BillingApi = ReturnType<typeof createBillingApi>;
