import type { EnquiryStatus, OrderRoute, OrderStatus } from '../client/schemas';
import type { DesignRequestStatus } from '../designs/schemas';
import type { PageParams } from '../paging';

/** The Super Admin order, enquiry and design-request lists (the shapes are shared with the portals). */
export interface AdminOrderParams extends PageParams {
  route?: OrderRoute;
  clientId?: string;
  status?: OrderStatus;
  /** Whose move it is: the portal's "Awaiting Dealer" / "Awaiting Client". */
  awaiting?: 'Dealer' | 'Client';
  overdue?: boolean;
  search?: string;
}
export interface AdminEnquiryParams extends PageParams {
  clientId?: string;
  status?: EnquiryStatus;
  search?: string;
}
export interface AdminDesignParams extends PageParams {
  status?: DesignRequestStatus;
  designerId?: string;
  unassigned?: boolean;
  search?: string;
}
