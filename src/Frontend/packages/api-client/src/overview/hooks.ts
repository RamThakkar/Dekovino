import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import type { OverviewApi, OverviewAudience } from './api';
import type { Overview } from './schemas';

export const overviewKeys = {
  all: ['overview'] as const,
  of: (audience: OverviewAudience) => [...overviewKeys.all, audience] as const,
};

export function useOverview(api: OverviewApi, audience: OverviewAudience = 'admin'): UseQueryResult<Overview> {
  return useQuery({ queryKey: overviewKeys.of(audience), queryFn: () => api.get(audience) });
}
