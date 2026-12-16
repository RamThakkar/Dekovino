import type { HttpClient } from '../http';
import { loggedNoticeSchema, type LoggedNotice } from '../designs/schemas';
import { noticeSchema, type Notice } from '../notifications/schemas';
import {
  clientDealerDetailSchema,
  clientProfileSchema,
  enquirySchema,
  orderDetailSchema,
  pagedClientBrandsSchema,
  pagedClientDealersSchema,
  pagedClientNoticesSchema,
  pagedEnquiriesSchema,
  pagedOrdersSchema,
  requestKindSchema,
  type ClientDealerDetail,
  type ClientEnquiriesParams,
  type ClientListParams,
  type ClientDealersParams,
  type ClientOrdersParams,
  type ClientProfile,
  type Enquiry,
  type OrderDetail,
  type OrderStatus,
  type RequestKind,
} from './schemas';

const path = (base: string, id: string, action = '') => `${base}/${encodeURIComponent(id)}${action}`;

/** The client portal: the signed-in company's profile, brands, dealers, enquiries, orders and notifications. */
export function createClientPortalApi(http: HttpClient) {
  return {
    async profile(): Promise<ClientProfile> {
      return clientProfileSchema.parse(await http.get<unknown>('/api/client/profile'));
    },
    async brands(params: ClientListParams = {}) {
      return pagedClientBrandsSchema.parse(await http.get<unknown>('/api/client/brands', { query: { ...params } }));
    },
    async dealers(params: ClientDealersParams = {}) {
      return pagedClientDealersSchema.parse(await http.get<unknown>('/api/client/dealers', { query: { ...params } }));
    },
    async dealer(id: string): Promise<ClientDealerDetail> {
      return clientDealerDetailSchema.parse(await http.get<unknown>(path('/api/client/dealers', id)));
    },
    /** Remind a dealer who hasn't activated yet. */
    async remindDealer(id: string): Promise<LoggedNotice> {
      return loggedNoticeSchema.parse(await http.post<unknown>(path('/api/client/dealers', id, '/reminders')));
    },
    async enquiries(params: ClientEnquiriesParams = {}) {
      return pagedEnquiriesSchema.parse(await http.get<unknown>('/api/client/enquiries', { query: { ...params } }));
    },
    async enquiry(id: string): Promise<Enquiry> {
      return enquirySchema.parse(await http.get<unknown>(path('/api/client/enquiries', id)));
    },
    async replyEnquiry(id: string, answer: string): Promise<Enquiry> {
      return enquirySchema.parse(await http.post<unknown>(path('/api/client/enquiries', id, '/reply'), { answer }));
    },
    async reviewEnquiry(id: string): Promise<Enquiry> {
      return enquirySchema.parse(await http.post<unknown>(path('/api/client/enquiries', id, '/review')));
    },
    async closeEnquiry(id: string): Promise<Enquiry> {
      return enquirySchema.parse(await http.post<unknown>(path('/api/client/enquiries', id, '/close')));
    },
    async orders(params: ClientOrdersParams = {}) {
      return pagedOrdersSchema.parse(await http.get<unknown>('/api/client/orders', { query: { ...params } }));
    },
    async order(id: string): Promise<OrderDetail> {
      return orderDetailSchema.parse(await http.get<unknown>(path('/api/client/orders', id)));
    },
    /** Dealer orders waiting for the dealer: log a reminder. */
    async remindOrderDealer(id: string): Promise<LoggedNotice> {
      return loggedNoticeSchema.parse(await http.post<unknown>(path('/api/client/orders', id, '/reminders')));
    },
    /** Direct orders just placed: the available quantity, delivery days and (optionally) the total. */
    async confirmDirectOrder(id: string, input: { quantity: number; deliveryDays: number; total?: number }): Promise<OrderDetail> {
      return orderDetailSchema.parse(await http.post<unknown>(path('/api/client/orders', id, '/confirm'), input));
    },
    /** Paid direct orders: move to a fulfilment status (OutForDelivery, Delivered). */
    async fulfilDirectOrder(id: string, status: OrderStatus, note?: string): Promise<OrderDetail> {
      return orderDetailSchema.parse(await http.post<unknown>(path('/api/client/orders', id, '/status'), { status, note: note ?? null }));
    },
    async notifications(params: { pendingOnly?: boolean; pageNumber?: number; pageSize?: number } = {}) {
      return pagedClientNoticesSchema.parse(await http.get<unknown>('/api/client/notifications', { query: { ...params } }));
    },
    async acknowledgeNotification(id: string): Promise<Notice> {
      return noticeSchema.parse(await http.post<unknown>(path('/api/client/notifications', id, '/acknowledge')));
    },
    async requestKinds(): Promise<RequestKind[]> {
      return requestKindSchema.array().parse(await http.get<unknown>('/api/client/requests/kinds'));
    },
    /** Ask the platform admin for something (password reset, contact change). */
    async sendRequest(kind: string, note?: string): Promise<Notice> {
      return noticeSchema.parse(await http.post<unknown>('/api/client/requests', { kind, note: note ?? null }));
    },
  };
}
export type ClientPortalApi = ReturnType<typeof createClientPortalApi>;
