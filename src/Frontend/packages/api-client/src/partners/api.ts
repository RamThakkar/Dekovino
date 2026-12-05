import type { HttpClient } from '../http';
import {
  clientDetailSchema,
  dealerDetailSchema,
  importResultSchema,
  pagedClientSummariesSchema,
  pagedDealerSummariesSchema,
  type ClientDetail,
  type ClientImportRow,
  type DealerDetail,
  type DealerImportRow,
  type ImportResult,
  type OnboardClientInput,
  type OnboardDealerInput,
  type PartnerSearchParams,
  type UpdateClientInput,
  type UpdateDealerInput,
} from './schemas';

const clients = '/api/partners/clients';
const dealers = '/api/partners/dealers';
const one = (base: string, id: string, action = '') => `${base}/${encodeURIComponent(id)}${action}`;

/** Super Admin: onboard and manage client companies and their dealers. */
export function createPartnersApi(http: HttpClient) {
  return {
    searchClients: async (params: PartnerSearchParams = {}) =>
      pagedClientSummariesSchema.parse(await http.get<unknown>(clients, { query: { ...params } })),
    getClient: async (id: string): Promise<ClientDetail> => clientDetailSchema.parse(await http.get<unknown>(one(clients, id))),
    onboardClient: async (input: OnboardClientInput): Promise<ClientDetail> => clientDetailSchema.parse(await http.post<unknown>(clients, input)),
    updateClient: async (id: string, input: UpdateClientInput): Promise<ClientDetail> =>
      clientDetailSchema.parse(await http.put<unknown>(one(clients, id), input)),
    importClients: async (rows: ClientImportRow[]): Promise<ImportResult> =>
      importResultSchema.parse(await http.post<unknown>(`${clients}/import`, { rows })),
    renewClient: (id: string, accessValidTill: string) => http.post<void>(one(clients, id, '/renew'), { accessValidTill }),
    revokeClient: (id: string) => http.post<void>(one(clients, id, '/revoke')),
    restoreClient: (id: string) => http.post<void>(one(clients, id, '/restore')),
    setClientPassword: (id: string, password: string) => http.put<void>(one(clients, id, '/password'), { password }),
    removeClient: (id: string) => http.delete<void>(one(clients, id)),

    searchDealers: async (clientId: string, params: PartnerSearchParams = {}) =>
      pagedDealerSummariesSchema.parse(await http.get<unknown>(one(clients, clientId, '/dealers'), { query: { ...params } })),
    getDealer: async (id: string): Promise<DealerDetail> => dealerDetailSchema.parse(await http.get<unknown>(one(dealers, id))),
    onboardDealer: async (clientId: string, input: OnboardDealerInput): Promise<DealerDetail> =>
      dealerDetailSchema.parse(await http.post<unknown>(one(clients, clientId, '/dealers'), input)),
    updateDealer: async (id: string, input: UpdateDealerInput): Promise<DealerDetail> =>
      dealerDetailSchema.parse(await http.put<unknown>(one(dealers, id), input)),
    importDealers: async (clientId: string, rows: DealerImportRow[]): Promise<ImportResult> =>
      importResultSchema.parse(await http.post<unknown>(one(clients, clientId, '/dealers/import'), { rows })),
    renewDealer: (id: string, accessValidTill: string) => http.post<void>(one(dealers, id, '/renew'), { accessValidTill }),
    revokeDealer: (id: string) => http.post<void>(one(dealers, id, '/revoke')),
    restoreDealer: (id: string) => http.post<void>(one(dealers, id, '/restore')),
    setDealerPassword: (id: string, password: string) => http.put<void>(one(dealers, id, '/password'), { password }),
    removeDealer: (id: string) => http.delete<void>(one(dealers, id)),
  };
}
export type PartnersApi = ReturnType<typeof createPartnersApi>;
