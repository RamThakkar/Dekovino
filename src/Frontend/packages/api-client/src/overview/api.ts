import type { HttpClient } from '../http';
import { overviewSchema, type Overview } from './schemas';

/** The Super Admin overview: counts and items that need attention across modules. */
export function createOverviewApi(http: HttpClient) {
  return {
    async get(): Promise<Overview> {
      return overviewSchema.parse(await http.get<unknown>('/api/overview'));
    },
  };
}
export type OverviewApi = ReturnType<typeof createOverviewApi>;
