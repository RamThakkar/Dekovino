import type { HttpClient } from '../http';
import { enquirySchema, orderDetailSchema, pagedEnquiriesSchema, pagedOrdersSchema, type Enquiry, type OrderDetail, type OrderStatus } from '../client/schemas';
import { designRequestSchema, loggedNoticeSchema, pagedDesignRequestsSchema, type DesignRequest, type DesignRequestStatus, type LoggedNotice } from '../designs/schemas';
import type { AdminDesignParams, AdminEnquiryParams, AdminOrderParams } from './schemas';

const enc = encodeURIComponent;
const orders = '/api/ordering/orders';
const enquiries = '/api/engagement/enquiries';
const designs = '/api/engagement/design-requests';

/** Super Admin work queues: orders, customer enquiries and custom design requests. */
export function createOperationsApi(http: HttpClient) {
  return {
    orders: async (params: AdminOrderParams = {}) => pagedOrdersSchema.parse(await http.get<unknown>(orders, { query: { ...params, pageSize: 100 } })),
    getOrder: async (id: string): Promise<OrderDetail> => orderDetailSchema.parse(await http.get<unknown>(`${orders}/${enc(id)}`)),
    setQuote: async (id: string, total: number): Promise<OrderDetail> => orderDetailSchema.parse(await http.put<unknown>(`${orders}/${enc(id)}/quote`, { total })),
    changeOrderStatus: async (id: string, status: OrderStatus, note: string | null): Promise<OrderDetail> =>
      orderDetailSchema.parse(await http.post<unknown>(`${orders}/${enc(id)}/status`, { status, note })),

    enquiries: async (params: AdminEnquiryParams = {}) => pagedEnquiriesSchema.parse(await http.get<unknown>(enquiries, { query: { ...params, pageSize: 100 } })),
    getEnquiry: async (id: string): Promise<Enquiry> => enquirySchema.parse(await http.get<unknown>(`${enquiries}/${enc(id)}`)),
    replyEnquiry: async (id: string, answer: string): Promise<Enquiry> => enquirySchema.parse(await http.post<unknown>(`${enquiries}/${enc(id)}/reply`, { answer })),
    closeEnquiry: async (id: string): Promise<Enquiry> => enquirySchema.parse(await http.post<unknown>(`${enquiries}/${enc(id)}/close`)),

    designRequests: async (params: AdminDesignParams = {}) => pagedDesignRequestsSchema.parse(await http.get<unknown>(designs, { query: { ...params, pageSize: 100 } })),
    getDesignRequest: async (id: string): Promise<DesignRequest> => designRequestSchema.parse(await http.get<unknown>(`${designs}/${enc(id)}`)),
    assignDesigner: async (id: string, designerId: string): Promise<DesignRequest> =>
      designRequestSchema.parse(await http.put<unknown>(`${designs}/${enc(id)}/designer`, { designerId })),
    changeDesignStatus: async (id: string, status: DesignRequestStatus): Promise<DesignRequest> =>
      designRequestSchema.parse(await http.post<unknown>(`${designs}/${enc(id)}/status`, { status })),
    remindDesigner: async (id: string): Promise<LoggedNotice> => loggedNoticeSchema.parse(await http.post<unknown>(`${designs}/${enc(id)}/reminders`)),
  };
}
export type OperationsApi = ReturnType<typeof createOperationsApi>;
