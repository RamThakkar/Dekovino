import type { HttpClient } from '../http';
import { bannerSchema, type Banner } from '../catalogue/schemas';
import { packageSchema, type Package } from '../billing/schemas';
import { pagedSchema } from '../paging';
import { storeSceneSchema, type StoreScene } from '../scenes/schemas';
import {
  storeBrandSchema, storeCatalogueSchema, storeCategorySchema, storeFiltersSchema, storeOfferSchema, storePincodeSchema, storeProductDetailSchema, storeProductSchema,
  type StoreBrand, type StoreCatalogue, type StoreCategory, type StoreFilters, type StoreOffer, type StorePincode, type StoreProductDetail, type StoreProductParams,
} from './schemas';

const pagedProducts = pagedSchema(storeProductSchema);
const enc = encodeURIComponent;

/** The public storefront: anyone can browse; no sign-in needed. */
export function createStoreApi(http: HttpClient) {
  return {
    categories: async (): Promise<StoreCategory[]> => storeCategorySchema.array().parse(await http.get<unknown>('/api/store/categories')),
    brands: async (params: { categoryId?: string; search?: string; sort?: 'Featured' | 'Name' } = {}): Promise<StoreBrand[]> =>
      storeBrandSchema.array().parse(await http.get<unknown>('/api/store/brands', { query: { ...params } })),
    catalogues: async (params: { categoryId?: string; brandId?: string; search?: string } = {}): Promise<StoreCatalogue[]> =>
      storeCatalogueSchema.array().parse(await http.get<unknown>('/api/store/catalogues', { query: { ...params } })),
    products: async (params: StoreProductParams = {}) => pagedProducts.parse(await http.get<unknown>('/api/store/products', { query: { pageSize: 24, ...params } })),
    filters: async (params: { categoryId?: string; brandId?: string } = {}): Promise<StoreFilters> =>
      storeFiltersSchema.parse(await http.get<unknown>('/api/store/products/filters', { query: { ...params } })),
    product: async (id: string): Promise<StoreProductDetail> => storeProductDetailSchema.parse(await http.get<unknown>(`/api/store/products/${enc(id)}`)),
    banners: async (): Promise<Banner[]> => bannerSchema.array().parse(await http.get<unknown>('/api/store/banners')),
    offers: async (params: { kind?: 'PromoCode' | 'DiscountedRange'; brandId?: string } = {}): Promise<StoreOffer[]> =>
      storeOfferSchema.array().parse(await http.get<unknown>('/api/store/offers', { query: { ...params } })),
    scenes: async (): Promise<StoreScene[]> => storeSceneSchema.array().parse(await http.get<unknown>('/api/store/scenes')),
    packages: async (): Promise<Package[]> => packageSchema.array().parse(await http.get<unknown>('/api/store/packages')),
    pincode: async (code: string): Promise<StorePincode> => storePincodeSchema.parse(await http.get<unknown>(`/api/store/pincodes/${enc(code)}`)),
  };
}
export type StoreApi = ReturnType<typeof createStoreApi>;
