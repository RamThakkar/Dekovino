import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';
import type { PincodesApi } from './api';
import type {
  PagedPincodes,
  RegisterPincodeInput,
  SearchPincodesParams,
  ServiceablePincode,
} from './schemas';

/** Stable query keys for cache management and targeted invalidation. */
export const pincodeKeys = {
  all: ['pincodes'] as const,
  list: (params: SearchPincodesParams) => [...pincodeKeys.all, 'list', params] as const,
  detail: (code: string) => [...pincodeKeys.all, 'detail', code] as const,
};

export function useSearchPincodes(
  api: PincodesApi,
  params: SearchPincodesParams,
): UseQueryResult<PagedPincodes> {
  return useQuery({
    queryKey: pincodeKeys.list(params),
    queryFn: () => api.search(params),
    placeholderData: (previous) => previous,
  });
}

export function usePincode(api: PincodesApi, code: string): UseQueryResult<ServiceablePincode> {
  return useQuery({
    queryKey: pincodeKeys.detail(code),
    queryFn: () => api.getByCode(code),
    enabled: code.length > 0,
  });
}

export function useRegisterPincode(
  api: PincodesApi,
): UseMutationResult<ServiceablePincode, Error, RegisterPincodeInput> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: RegisterPincodeInput) => api.register(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: pincodeKeys.all });
    },
  });
}

export function useSetPincodeServiceable(
  api: PincodesApi,
): UseMutationResult<void, Error, { code: string; isServiceable: boolean }> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ code, isServiceable }) => api.setServiceable(code, isServiceable),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: pincodeKeys.all });
    },
  });
}
