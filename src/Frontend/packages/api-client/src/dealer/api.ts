import type { HttpClient } from '../http';
import { orderDetailSchema, pagedOrdersSchema, type OrderDetail } from '../client/schemas';
import { dealerProfileSchema, type ConfirmDealerOrderInput, type DealerOrderStage, type DealerProfile } from './schemas';

const enc = encodeURIComponent;
const order = (id: string, action = '') => `/api/dealer/orders/${enc(id)}${action}`;

/** The dealer portal: the dealer's profile and brands, and the orders it fulfils. */
export function createDealerPortalApi(http: HttpClient) {
  return {
    profile: async (): Promise<DealerProfile> => dealerProfileSchema.parse(await http.get<unknown>('/api/dealer/profile')),
    /** Switches an assigned brand on or off: only orders of active brands reach the dealer. */
    setBrandActive: async (brandId: string, active: boolean): Promise<DealerProfile> =>
      dealerProfileSchema.parse(await http.put<unknown>(`/api/dealer/brands/${enc(brandId)}`, { active })),
    orders: async (stage: DealerOrderStage, search?: string) =>
      pagedOrdersSchema.parse(await http.get<unknown>('/api/dealer/orders', { query: { stage, ...(search ? { search } : {}), pageSize: 100 } })),
    order: async (id: string): Promise<OrderDetail> => orderDetailSchema.parse(await http.get<unknown>(order(id))),
    confirm: async (id: string, input: ConfirmDealerOrderInput): Promise<OrderDetail> =>
      orderDetailSchema.parse(await http.post<unknown>(order(id, '/confirm'), input)),
    deliveryToday: async (id: string): Promise<OrderDetail> => orderDetailSchema.parse(await http.post<unknown>(order(id, '/delivery-today'))),
    /** Attaches the signed delivery challan (an upload with purpose `delivery-challan`); the order is then delivered. */
    uploadChallan: async (id: string, uploadKey: string): Promise<OrderDetail> =>
      orderDetailSchema.parse(await http.put<unknown>(order(id, '/challan'), { uploadKey })),
  };
}
export type DealerPortalApi = ReturnType<typeof createDealerPortalApi>;
