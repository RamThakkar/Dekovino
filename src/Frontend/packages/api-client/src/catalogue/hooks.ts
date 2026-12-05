import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { overviewKeys } from '../overview/hooks';
import type { CatalogueApi } from './api';

export const catalogueKeys = {
  all: ['catalogue'] as const,
  categories: (includeInactive: boolean) => [...catalogueKeys.all, 'categories', includeInactive] as const,
  brands: (clientId: string, search: string) => [...catalogueKeys.all, 'brands', clientId, search] as const,
  brandCatalogues: (brandId: string) => [...catalogueKeys.all, 'brand-catalogues', brandId] as const,
};

export const useCategories = (api: CatalogueApi, includeInactive = false) =>
  useQuery({ queryKey: catalogueKeys.categories(includeInactive), queryFn: () => api.categories(includeInactive), staleTime: 5 * 60_000 });
export const useBrands = (api: CatalogueApi, clientId: string | undefined, search = '') =>
  useQuery({
    queryKey: catalogueKeys.brands(clientId ?? '', search),
    queryFn: () => api.brands(clientId ?? '', { ...(search ? { search } : {}), pageSize: 100 }),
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
