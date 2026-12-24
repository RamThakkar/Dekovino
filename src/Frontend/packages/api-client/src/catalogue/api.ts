import type { HttpClient } from '../http';
import { brandSchema, type Brand } from '../partners/schemas';
import { pagedSchema, type PageParams } from '../paging';
import {
  bannerSchema,
  categorySchema,
  eCatalogueSchema,
  productSchema,
  type Banner,
  type BannerInput,
  type BannerState,
  type Category,
  type CreateCategoryInput,
  type ECatalogue,
  type ECatalogueInput,
  type Product,
  type ProductInput,
  type ProductSearchParams,
  type RegisterBrandInput,
  type UpdateCategoryInput,
} from './schemas';

const pagedBrands = pagedSchema(brandSchema);
const pagedProducts = pagedSchema(productSchema);
const pagedBanners = pagedSchema(bannerSchema);
const pagedCatalogues = pagedSchema(eCatalogueSchema);
const enc = encodeURIComponent;
const client = (clientId: string, rest: string) => `/api/catalogue/clients/${enc(clientId)}/${rest}`;

/** Super Admin catalogue: categories, brands, products, banners and e-catalogues. */
export function createCatalogueApi(http: HttpClient) {
  return {
    categories: async (includeInactive = false): Promise<Category[]> =>
      categorySchema.array().parse(await http.get<unknown>('/api/catalogue/categories', { query: { includeInactive } })),
    createCategory: async (input: CreateCategoryInput): Promise<Category> =>
      categorySchema.parse(await http.post<unknown>('/api/catalogue/categories', input)),
    updateCategory: async (id: string, input: UpdateCategoryInput): Promise<Category> =>
      categorySchema.parse(await http.put<unknown>(`/api/catalogue/categories/${enc(id)}`, input)),

    brands: async (clientId: string, params: { search?: string } & PageParams = {}) =>
      pagedBrands.parse(await http.get<unknown>(client(clientId, 'brands'), { query: { ...params } })),
    registerBrand: async (clientId: string, input: RegisterBrandInput): Promise<Brand> =>
      brandSchema.parse(await http.post<unknown>(client(clientId, 'brands'), input)),
    /** Activates a pending brand, or renews an active one, until `accessValidTill`. */
    activateBrand: async (id: string, accessValidTill: string): Promise<Brand> =>
      brandSchema.parse(await http.post<unknown>(`/api/catalogue/brands/${enc(id)}/activate`, { accessValidTill })),
    /** Withdraws a brand's access at once; `activateBrand` with a new date restores it. */
    revokeBrand: async (id: string): Promise<Brand> =>
      brandSchema.parse(await http.post<unknown>(`/api/catalogue/brands/${enc(id)}/revoke`)),
    brandCatalogues: async (brandId: string): Promise<ECatalogue[]> =>
      eCatalogueSchema.array().parse(await http.get<unknown>(`/api/catalogue/brands/${enc(brandId)}/catalogues`)),

    products: async (clientId: string, params: ProductSearchParams = {}) =>
      pagedProducts.parse(await http.get<unknown>(client(clientId, 'products'), { query: { ...params } })),
    productGroups: async (clientId: string): Promise<string[]> =>
      (await http.get<string[]>(client(clientId, 'products/groups'))) ?? [],
    getProduct: async (id: string): Promise<Product> => productSchema.parse(await http.get<unknown>(`/api/catalogue/products/${enc(id)}`)),
    createProduct: async (clientId: string, input: ProductInput): Promise<Product> =>
      productSchema.parse(await http.post<unknown>(client(clientId, 'products'), input)),
    updateProduct: async (id: string, input: ProductInput): Promise<Product> =>
      productSchema.parse(await http.put<unknown>(`/api/catalogue/products/${enc(id)}`, input)),
    removeProduct: (id: string) => http.delete<void>(`/api/catalogue/products/${enc(id)}`),

    banners: async (params: { search?: string; status?: BannerState } & PageParams = {}) =>
      pagedBanners.parse(await http.get<unknown>('/api/catalogue/banners', { query: { ...params } })),
    createBanner: async (input: BannerInput): Promise<Banner> => bannerSchema.parse(await http.post<unknown>('/api/catalogue/banners', input)),
    updateBanner: async (id: string, input: BannerInput): Promise<Banner> =>
      bannerSchema.parse(await http.put<unknown>(`/api/catalogue/banners/${enc(id)}`, input)),
    removeBanner: (id: string) => http.delete<void>(`/api/catalogue/banners/${enc(id)}`),

    eCatalogues: async (clientId: string, params: { search?: string; categoryId?: string; brandId?: string } & PageParams = {}) =>
      pagedCatalogues.parse(await http.get<unknown>(client(clientId, 'e-catalogues'), { query: { ...params } })),
    /** Every uploaded e-catalogue (all clients, or one with clientId), newest first. */
    allECatalogues: async (params: { clientId?: string; search?: string } & PageParams = {}) =>
      pagedCatalogues.parse(await http.get<unknown>('/api/catalogue/e-catalogues', { query: { ...params } })),
    uploadECatalogue: async (clientId: string, input: ECatalogueInput): Promise<ECatalogue> =>
      eCatalogueSchema.parse(await http.post<unknown>(client(clientId, 'e-catalogues'), input)),
  };
}
export type CatalogueApi = ReturnType<typeof createCatalogueApi>;
