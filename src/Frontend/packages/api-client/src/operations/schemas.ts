import type { EnquiryStatus, OrderRoute, OrderStatus } from '../client/schemas';
import type { DesignRequestStatus } from '../designs/schemas';

/** The Super Admin order, enquiry and design-request lists (the shapes are shared with the portals). */
export interface AdminOrderParams {
  route?: OrderRoute;
  clientId?: string;
  status?: OrderStatus;
  overdue?: boolean;
  search?: string;
}
export interface AdminEnquiryParams {
  clientId?: string;
  status?: EnquiryStatus;
  search?: string;
}
export interface AdminDesignParams {
  status?: DesignRequestStatus;
  designerId?: string;
  unassigned?: boolean;
  search?: string;
}
