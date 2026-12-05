import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import type { OverviewApi } from './api';
import type { Overview } from './schemas';

export const overviewKeys = {
  all: ['overview'] as const,
};

export function useOverview(api: OverviewApi): UseQueryResult<Overview> {
  return useQuery({ queryKey: overviewKeys.all, queryFn: () => api.get() });
}
