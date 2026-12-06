import type { HttpClient } from '../http';
import { pagedSchema } from '../paging';
import { packageSchema, type Package, type PackageInput } from './schemas';

const pagedPackages = pagedSchema(packageSchema);
const base = '/api/billing/packages';
const one = (id: string) => `${base}/${encodeURIComponent(id)}`;

/** Package prices (Super Admin). Payments are not part of this module yet. */
export function createBillingApi(http: HttpClient) {
  return {
    packages: async (params: { search?: string; isActive?: boolean } = {}) =>
      pagedPackages.parse(await http.get<unknown>(base, { query: { ...params, pageSize: 100 } })),
    createPackage: async (input: PackageInput): Promise<Package> => packageSchema.parse(await http.post<unknown>(base, input)),
    updatePackage: async (id: string, input: PackageInput): Promise<Package> => packageSchema.parse(await http.put<unknown>(one(id), input)),
    removePackage: (id: string) => http.delete<void>(one(id)),
  };
}
export type BillingApi = ReturnType<typeof createBillingApi>;
