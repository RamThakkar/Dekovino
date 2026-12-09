import { useQueries, useQuery } from '@tanstack/react-query';
import type { StoreApi } from './api';
import type { StoreProduct, StoreProductParams } from './schemas';

export const storeKeys = {
  all: ['store'] as const,
  categories: ['store', 'categories'] as const,
  brands: (p: object) => ['store', 'brands', p] as const,
  catalogues: (p: object) => ['store', 'catalogues', p] as const,
  products: (p: StoreProductParams) => ['store', 'products', p] as const,
  filters: (p: object) => ['store', 'filters', p] as const,
  product: (id: string) => ['store', 'product', id] as const,
  banners: ['store', 'banners'] as const,
  offers: (p: object) => ['store', 'offers', p] as const,
  packages: ['store', 'packages'] as const,
  scenes: ['store', 'scenes'] as const,
};

// The catalogue changes slowly: keep it for a few minutes between pages.
const fresh = { staleTime: 5 * 60_000 };
export const useStoreCategories = (api: StoreApi) => useQuery({ queryKey: storeKeys.categories, queryFn: api.categories, ...fresh });
export const useStoreBrands = (api: StoreApi, params: { categoryId?: string; search?: string; sort?: 'Featured' | 'Name' } = {}, enabled = true) =>
  useQuery({ queryKey: storeKeys.brands(params), queryFn: () => api.brands(params), enabled, ...fresh });
export const useStoreCatalogues = (api: StoreApi, params: { categoryId?: string; brandId?: string; search?: string } = {}) =>
  useQuery({ queryKey: storeKeys.catalogues(params), queryFn: () => api.catalogues(params), placeholderData: (prev) => prev, ...fresh });
export const useStoreProducts = (api: StoreApi, params: StoreProductParams = {}, enabled = true) =>
  useQuery({ queryKey: storeKeys.products(params), queryFn: () => api.products(params), enabled, placeholderData: (prev) => prev, ...fresh });
export const useStoreFilters = (api: StoreApi, params: { categoryId?: string; brandId?: string } = {}) =>
  useQuery({ queryKey: storeKeys.filters(params), queryFn: () => api.filters(params), ...fresh });
export const useStoreProduct = (api: StoreApi, id: string | undefined) =>
  useQuery({ queryKey: storeKeys.product(id ?? ''), queryFn: () => api.product(id ?? ''), enabled: !!id, ...fresh });
/** Several designs by id (each cached like the product page); removed ones are left out. */
export function useStoreProductsById(api: StoreApi, ids: readonly string[]): Record<string, StoreProduct> {
  const unique = [...new Set(ids)];
  const results = useQueries({ queries: unique.map((id) => ({ queryKey: storeKeys.product(id), queryFn: () => api.product(id), retry: false, ...fresh })) });
  return Object.fromEntries(results.flatMap((result) => (result.data ? [[result.data.product.id, result.data.product] as const] : [])));
}
export const useStoreBanners = (api: StoreApi) => useQuery({ queryKey: storeKeys.banners, queryFn: api.banners, ...fresh });
export const useStoreOffers = (api: StoreApi, params: { kind?: 'PromoCode' | 'DiscountedRange'; brandId?: string } = {}) =>
  useQuery({ queryKey: storeKeys.offers(params), queryFn: () => api.offers(params), ...fresh });
/** The visualizer's sample rooms: every published scene (refreshed often, so a newly published room shows soon). */
export const useStoreScenes = (api: StoreApi) => useQuery({ queryKey: storeKeys.scenes, queryFn: api.scenes, staleTime: 60_000 });
export const useStorePackages = (api: StoreApi) => useQuery({ queryKey: storeKeys.packages, queryFn: api.packages, ...fresh });
