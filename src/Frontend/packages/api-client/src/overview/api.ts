import type { HttpClient } from '../http';
import { overviewSchema, type Overview } from './schemas';

/** Whose dashboard: the same counts-and-attention shape for every app, each on its own route. */
export type OverviewAudience = 'admin' | 'client' | 'designer' | 'dealer';

const routes: Record<OverviewAudience, string> = {
  admin: '/api/overview',
  client: '/api/client/overview',
  designer: '/api/designer/overview',
  dealer: '/api/dealer/overview',
};

/** Dashboard counts and the items that need attention (Super Admin overview, the designer's work desk, ...). */
export function createOverviewApi(http: HttpClient) {
  return {
    async get(audience: OverviewAudience = 'admin'): Promise<Overview> {
      return overviewSchema.parse(await http.get<unknown>(routes[audience]));
    },
  };
}
export type OverviewApi = ReturnType<typeof createOverviewApi>;
