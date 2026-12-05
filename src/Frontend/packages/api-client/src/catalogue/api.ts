import type { HttpClient } from '../http';
import { brandSchema, type Brand } from '../partners/schemas';
import { pagedSchema } from '../paging';
import { categorySchema, eCatalogueSchema, type Category, type ECatalogue, type RegisterBrandInput } from './schemas';

const pagedBrands = pagedSchema(brandSchema);
const enc = encodeURIComponent;

/** Super Admin catalogue: categories, a client's brands and their catalogues. */
export function createCatalogueApi(http: HttpClient) {
  return {
    categories: async (includeInactive = false): Promise<Category[]> =>
      categorySchema.array().parse(await http.get<unknown>('/api/catalogue/categories', { query: { includeInactive } })),
    brands: async (clientId: string, params: { search?: string; pageSize?: number } = {}) =>
      pagedBrands.parse(await http.get<unknown>(`/api/catalogue/clients/${enc(clientId)}/brands`, { query: { ...params } })),
    registerBrand: async (clientId: string, input: RegisterBrandInput): Promise<Brand> =>
      brandSchema.parse(await http.post<unknown>(`/api/catalogue/clients/${enc(clientId)}/brands`, input)),
    /** Activates a pending brand, or renews an active one, until `accessValidTill`. */
    activateBrand: async (id: string, accessValidTill: string): Promise<Brand> =>
      brandSchema.parse(await http.post<unknown>(`/api/catalogue/brands/${enc(id)}/activate`, { accessValidTill })),
    brandCatalogues: async (brandId: string): Promise<ECatalogue[]> =>
      eCatalogueSchema.array().parse(await http.get<unknown>(`/api/catalogue/brands/${enc(brandId)}/catalogues`)),
  };
}
export type CatalogueApi = ReturnType<typeof createCatalogueApi>;
