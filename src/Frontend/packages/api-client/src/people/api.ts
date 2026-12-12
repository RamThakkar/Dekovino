import type { HttpClient } from '../http';
import type { PageParams } from '../paging';
import {
  dashboardChoicesSchema, dashboardGrantSchema, designerSchema, managedUserSchema, pagedDashboardGrantsSchema, pagedDesignersSchema,
  pagedManagedUsersSchema, userFormOptionsSchema, workAreasSchema,
  type CreateUserInput, type DashboardGrant, type Designer, type DesignerInput, type ManagedUser, type UpdateUserInput,
} from './schemas';

const enc = encodeURIComponent;
const users = '/api/access/user-management';
const designers = '/api/access/designers';
const grants = '/api/access/dashboard-access';

/** Super Admin people: platform users and their modules, designers, client dashboard access. */
export function createPeopleApi(http: HttpClient) {
  return {
    userOptions: async () => userFormOptionsSchema.parse(await http.get<unknown>(`${users}/options`)),
    users: async (params: { search?: string; role?: string } & PageParams = {}) => pagedManagedUsersSchema.parse(await http.get<unknown>(users, { query: { pageSize: 100, ...params } })),
    createUser: async (input: CreateUserInput): Promise<ManagedUser> => managedUserSchema.parse(await http.post<unknown>(users, input)),
    deactivateUser: async (id: string): Promise<ManagedUser> => managedUserSchema.parse(await http.post<unknown>(`${users}/${enc(id)}/deactivate`)),
    reactivateUser: async (id: string): Promise<ManagedUser> => managedUserSchema.parse(await http.post<unknown>(`${users}/${enc(id)}/reactivate`)),
    removeUser: (id: string) => http.delete<void>(`${users}/${enc(id)}`),
    updateUser: async (id: string, input: UpdateUserInput): Promise<ManagedUser> => managedUserSchema.parse(await http.put<unknown>(`${users}/${enc(id)}`, input)),

    workAreas: async () => workAreasSchema.parse(await http.get<unknown>(`${designers}/work-areas`)),
    designers: async (params: { search?: string } & PageParams = {}) => pagedDesignersSchema.parse(await http.get<unknown>(designers, { query: { pageSize: 100, ...params } })),
    createDesigner: async (input: DesignerInput): Promise<Designer> => designerSchema.parse(await http.post<unknown>(designers, input)),
    updateDesigner: async (id: string, input: DesignerInput): Promise<Designer> => designerSchema.parse(await http.put<unknown>(`${designers}/${enc(id)}`, input)),
    revokeDesigner: (id: string) => http.post<void>(`${designers}/${enc(id)}/revoke`),
    restoreDesigner: (id: string) => http.post<void>(`${designers}/${enc(id)}/restore`),
    removeDesigner: (id: string) => http.delete<void>(`${designers}/${enc(id)}`),

    dashboards: async () => dashboardChoicesSchema.parse(await http.get<unknown>(`${grants}/dashboards`)),
    dashboardGrants: async (params: { search?: string; clientId?: string; status?: 'Active' | 'Expired' } & PageParams = {}) =>
      pagedDashboardGrantsSchema.parse(await http.get<unknown>(grants, { query: { pageSize: 100, ...params } })),
    createDashboardGrant: async (input: { userId: string; dashboard: string; validTill: string }): Promise<DashboardGrant> =>
      dashboardGrantSchema.parse(await http.post<unknown>(grants, input)),
    updateDashboardGrant: async (id: string, input: { dashboard: string; validTill: string }): Promise<DashboardGrant> =>
      dashboardGrantSchema.parse(await http.put<unknown>(`${grants}/${enc(id)}`, input)),
    removeDashboardGrant: (id: string) => http.delete<void>(`${grants}/${enc(id)}`),
  };
}
export type PeopleApi = ReturnType<typeof createPeopleApi>;
