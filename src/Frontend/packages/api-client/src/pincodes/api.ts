import type { HttpClient } from '../http';
import {
  pagedPincodesSchema,
  registerPincodeSchema,
  serviceablePincodeSchema,
  type PagedPincodes,
  type RegisterPincodeInput,
  type SearchPincodesParams,
  type ServiceablePincode,
} from './schemas';

const BASE = '/api/serviceability/pincodes';

/** Thin, typed wrappers over the pincode endpoints. Responses are schema-validated. */
export function createPincodesApi(http: HttpClient) {
  return {
    async search(params: SearchPincodesParams): Promise<PagedPincodes> {
      const data = await http.get<unknown>(BASE, {
        query: {
          region: params.region,
          serviceableOnly: params.serviceableOnly,
          search: params.search,
          pageNumber: params.pageNumber ?? 1,
          pageSize: params.pageSize ?? 20,
        },
      });
      return pagedPincodesSchema.parse(data);
    },

    async getByCode(code: string): Promise<ServiceablePincode> {
      const data = await http.get<unknown>(`${BASE}/${encodeURIComponent(code)}`);
      return serviceablePincodeSchema.parse(data);
    },

    async register(input: RegisterPincodeInput): Promise<ServiceablePincode> {
      const body = registerPincodeSchema.parse(input);
      const data = await http.post<unknown>(BASE, body);
      return serviceablePincodeSchema.parse(data);
    },

    async setServiceable(code: string, isServiceable: boolean): Promise<void> {
      await http.put<void>(
        `${BASE}/${encodeURIComponent(code)}/serviceable?isServiceable=${isServiceable}`,
      );
    },

    async remove(code: string): Promise<void> {
      await http.delete<void>(`${BASE}/${encodeURIComponent(code)}`);
    },
  };
}

export type PincodesApi = ReturnType<typeof createPincodesApi>;
