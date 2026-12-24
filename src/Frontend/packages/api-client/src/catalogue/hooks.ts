import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { overviewKeys } from '../overview/hooks';
import type { PageParams } from '../paging';
import type { CatalogueApi } from './api';
import type { BannerState, ProductSearchParams } from './schemas';

export const catalogueKeys = {
  all: ['catalogue'] as const,
  categories: (includeInactive: boolean) => [...catalogueKeys.all, 'categories', includeInactive] as const,
  brands: (clientId: string, search: string, page: PageParams = {}) => [...catalogueKeys.all, 'brands', clientId, search, page] as const,
  brandCatalogues: (brandId: string) => [...catalogueKeys.all, 'brand-catalogues', brandId] as const,
  products: (clientId: string, params: ProductSearchParams) => [...catalogueKeys.all, 'products', clientId, params] as const,
  productGroups: (clientId: string) => [...catalogueKeys.all, 'product-groups', clientId] as const,
  product: (id: string) => [...catalogueKeys.all, 'product', id] as const,
  banners: (params: object) => [...catalogueKeys.all, 'banners', params] as const,
  eCatalogues: (clientId: string, search: string, page: PageParams = {}) => [...catalogueKeys.all, 'e-catalogues', clientId, search, page] as const,
};

export const useCategories = (api: CatalogueApi, includeInactive = false) =>
  useQuery({ queryKey: catalogueKeys.categories(includeInactive), queryFn: () => api.categories(includeInactive), staleTime: 5 * 60_000 });
export const useBrands = (api: CatalogueApi, clientId: string | undefined, search = '', page: PageParams = {}) =>
  useQuery({
    queryKey: catalogueKeys.brands(clientId ?? '', search, page),
    queryFn: () => api.brands(clientId ?? '', { ...(search ? { search } : {}), pageSize: 100, ...page }),
    enabled: !!clientId,
    placeholderData: (prev) => prev,
  });
/**
 * Any catalogue change (a brand registered or activated) refreshes the catalogue lists, the
 * partner screens (their brand choices) and the overview. Forms show their own errors.
 */
export function useCatalogueMutation<TInput, TResult>(fn: (input: TInput) => Promise<TResult>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    meta: { notifyOnError: false },
    onSuccess: async () => {
      await Promise.all([catalogueKeys.all, ['partners'], overviewKeys.all].map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    },
  });
}
export const useBrandCatalogues = (api: CatalogueApi, brandId: string | undefined) =>
  useQuery({ queryKey: catalogueKeys.brandCatalogues(brandId ?? ''), queryFn: () => api.brandCatalogues(brandId ?? ''), enabled: !!brandId });

export const useProducts = (api: CatalogueApi, clientId: string | undefined, params: ProductSearchParams = {}) =>
  useQuery({
    queryKey: catalogueKeys.products(clientId ?? '', params),
    queryFn: () => api.products(clientId ?? '', params),
    enabled: !!clientId,
    placeholderData: (prev) => prev,
  });
export const useProductGroups = (api: CatalogueApi, clientId: string | undefined) =>
  useQuery({ queryKey: catalogueKeys.productGroups(clientId ?? ''), queryFn: () => api.productGroups(clientId ?? ''), enabled: !!clientId });
export const useProduct = (api: CatalogueApi, id: string | undefined) =>
  useQuery({ queryKey: catalogueKeys.product(id ?? ''), queryFn: () => api.getProduct(id ?? ''), enabled: !!id });
export const useBanners = (api: CatalogueApi, params: { search?: string; status?: BannerState } & PageParams = {}) =>
  useQuery({ queryKey: catalogueKeys.banners(params), queryFn: () => api.banners({ pageSize: 100, ...params }), placeholderData: (prev) => prev });
export const useAllECatalogues = (api: CatalogueApi, clientId: string | undefined, search = '', page: PageParams = {}) =>
  useQuery({
    queryKey: [...catalogueKeys.all, 'e-catalogues', 'all', clientId ?? '', search, page] as const,
    queryFn: () => api.allECatalogues({ ...(clientId ? { clientId } : {}), ...(search ? { search } : {}), ...page }),
    placeholderData: (prev) => prev,
  });
export const useECatalogues = (api: CatalogueApi, clientId: string | undefined, search = '', page: PageParams = {}) =>
  useQuery({
    queryKey: catalogueKeys.eCatalogues(clientId ?? '', search, page),
    queryFn: () => api.eCatalogues(clientId ?? '', { ...(search ? { search } : {}), pageSize: 100, ...page }),
    enabled: !!clientId,
    placeholderData: (prev) => prev,
  });
