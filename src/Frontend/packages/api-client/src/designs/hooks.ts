import { useMutation, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import type { FilesApi } from '../files/api';
import type { DesignerRequestsApi } from './api';
import type { DesignRequest, Hotspot, PagedDesignRequests, SearchMyDesignRequestsParams } from './schemas';

/** Upload purpose of a finished design (Storage:UploadPolicies). */
export const DESIGN_RESULT_PURPOSE = 'design-result';

export const designerRequestKeys = {
  all: ['designer-requests'] as const,
  list: (params: SearchMyDesignRequestsParams) => [...designerRequestKeys.all, 'list', params] as const,
  detail: (id: string) => [...designerRequestKeys.all, 'detail', id] as const,
};

export function useMyDesignRequests(
  api: DesignerRequestsApi,
  params: SearchMyDesignRequestsParams,
): UseQueryResult<PagedDesignRequests> {
  return useQuery({
    queryKey: designerRequestKeys.list(params),
    queryFn: () => api.search(params),
    placeholderData: (previous) => previous,
  });
}

export function useMyDesignRequest(api: DesignerRequestsApi, id: string | undefined): UseQueryResult<DesignRequest> {
  return useQuery({
    queryKey: designerRequestKeys.detail(id ?? ''),
    queryFn: () => api.get(id ?? ''),
    enabled: !!id,
  });
}

/**
 * The request board's changes. Each one refreshes the board, the work desk and the
 * notification count, since all of them show this request.
 */
export function useDesignRequestActions(
  api: DesignerRequestsApi,
  files: FilesApi,
  extraKeys: readonly (readonly unknown[])[] = [],
) {
  const queryClient = useQueryClient();
  const refresh = async (): Promise<void> => {
    await Promise.all([designerRequestKeys.all, ...extraKeys].map((queryKey) => queryClient.invalidateQueries({ queryKey })));
  };
  const options = { onSuccess: refresh };
  return {
    start: useMutation({ mutationFn: (id: string) => api.start(id), ...options }),
    /** Uploads the final image (purpose design-result) and attaches it: the request becomes Ready to return. */
    attachImage: useMutation({
      mutationFn: async ({ id, file }: { id: string; file: File }) => api.attachResult(id, await files.upload(DESIGN_RESULT_PURPOSE, file)),
      ...options,
    }),
    saveHotspots: useMutation({ mutationFn: ({ id, hotspots }: { id: string; hotspots: Hotspot[] }) => api.saveHotspots(id, hotspots), ...options }),
    publishToCustomer: useMutation({ mutationFn: ({ id, hotspots }: { id: string; hotspots: Hotspot[] }) => api.publishToCustomer(id, hotspots), ...options }),
    returnToCustomer: useMutation({ mutationFn: (id: string) => api.returnToCustomer(id), ...options }),
    nudgeCustomer: useMutation({ mutationFn: (id: string) => api.nudgeCustomer(id), ...options }),
  };
}
