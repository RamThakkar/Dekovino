import { z } from 'zod';
import { noticeSchema } from '../notifications/schemas';
import { pagedSchema } from '../paging';

/** Schemas mirroring the client portal contracts (/api/client/*). Only the signed-in company's records come back. */

export const partnerStatusSchema = z.enum(['PendingActivation', 'Active', 'Revoked']);
export type PartnerStatus = z.infer<typeof partnerStatusSchema>;

/** ClientDetailDto: the signed-in company. */
export const clientProfileSchema = z.object({
  id: z.guid(),
  code: z.string(),
  name: z.string(),
  email: z.string().nullable(),
  gst: z.string().nullable(),
  enquiryMobile: z.string().nullable(),
  salesMobile: z.string().nullable(),
  status: partnerStatusSchema,
  onboardedOn: z.string(),
  accessValidTill: z.string().nullable(),
  isAccessExpired: z.boolean(),
  dealerCount: z.number(),
  hasSignIn: z.boolean(),
  idProofUrl: z.string().nullable(),
  createdAtUtc: z.string(),
});
export type ClientProfile = z.infer<typeof clientProfileSchema>;

/** BrandDto. */
export const clientBrandSchema = z.object({
  id: z.guid(),
  code: z.string(),
  clientId: z.guid(),
  name: z.string(),
  categories: z.array(z.object({ id: z.guid(), slug: z.string(), name: z.string(), sortOrder: z.number(), isActive: z.boolean() })),
  onboardedOn: z.string(),
  accessValidTill: z.string(),
  status: z.enum(['PendingActivation', 'Active', 'Expired', 'Revoked']),
  thumbnailUrl: z.string().nullable(),
  productCount: z.number(),
});
export type ClientBrand = z.infer<typeof clientBrandSchema>;
export const pagedClientBrandsSchema = pagedSchema(clientBrandSchema);

const brandRefSchema = z.object({ id: z.guid(), code: z.string(), name: z.string() });

/** DealerSummaryDto. */
export const clientDealerSchema = z.object({
  id: z.guid(),
  code: z.string(),
  clientId: z.guid(),
  name: z.string(),
  mobile: z.string(),
  email: z.string().nullable(),
  referenceCode: z.string().nullable(),
  brands: z.array(brandRefSchema),
  servicePincodes: z.array(z.string()),
  status: partnerStatusSchema,
  onboardedOn: z.string(),
  accessValidTill: z.string().nullable(),
  isAccessExpired: z.boolean(),
  lastReminderAtUtc: z.string().nullable(),
});
export type ClientDealer = z.infer<typeof clientDealerSchema>;
export const pagedClientDealersSchema = pagedSchema(clientDealerSchema);

/** DealerDetailDto. */
export const clientDealerDetailSchema = clientDealerSchema.extend({
  address: z.string().nullable(),
  gst: z.string().nullable(),
  hasSignIn: z.boolean(),
  idProofUrl: z.string().nullable(),
  createdAtUtc: z.string(),
  activeBrandIds: z.array(z.guid()),
});
export type ClientDealerDetail = z.infer<typeof clientDealerDetailSchema>;

export const enquiryStatusSchema = z.enum(['AwaitingClient', 'InReview', 'Answered', 'Closed']);
export type EnquiryStatus = z.infer<typeof enquiryStatusSchema>;

/** EnquiryDto. */
export const enquirySchema = z.object({
  id: z.guid(),
  code: z.string(),
  client: z.object({ id: z.guid(), code: z.string().nullable(), name: z.string().nullable() }),
  subject: z.string(),
  question: z.string(),
  customerName: z.string(),
  customerMobile: z.string().nullable(),
  productId: z.guid().nullable(),
  productName: z.string().nullable(),
  status: enquiryStatusSchema,
  answer: z.string().nullable(),
  raisedAtUtc: z.string(),
  answeredAtUtc: z.string().nullable(),
});
export type Enquiry = z.infer<typeof enquirySchema>;
export const pagedEnquiriesSchema = pagedSchema(enquirySchema);

export const orderStatusSchema = z.enum(['Placed', 'Confirmed', 'PaymentDone', 'OutForDelivery', 'Delivered']);
export type OrderStatus = z.infer<typeof orderStatusSchema>;
export type OrderRoute = 'Dealer' | 'Direct';

const partyRefSchema = z.object({ id: z.guid(), code: z.string().nullable(), name: z.string().nullable(), mobile: z.string().nullable().optional() });

/** OrderSummaryDto. */
export const orderSummarySchema = z.object({
  id: z.guid(),
  code: z.string(),
  route: z.enum(['Dealer', 'Direct']),
  client: partyRefSchema,
  dealer: partyRefSchema.nullable(),
  customerName: z.string().nullable(),
  productName: z.string(),
  designCode: z.string(),
  brandName: z.string().nullable(),
  quantity: z.number(),
  total: z.number().nullable(),
  currency: z.string(),
  isQuotePending: z.boolean(),
  status: orderStatusSchema,
  awaiting: z.enum(['None', 'Dealer', 'Client', 'Customer']),
  isOverdue: z.boolean(),
  isPaid: z.boolean(),
  placedAtUtc: z.string(),
  statusChangedAtUtc: z.string(),
  confirmedQuantity: z.number().nullable(),
  deliveryDays: z.number().nullable(),
  lastReminderAtUtc: z.string().nullable(),
});
export type OrderSummary = z.infer<typeof orderSummarySchema>;
export const pagedOrdersSchema = pagedSchema(orderSummarySchema);

/** OrderDetailDto. */
export const orderDetailSchema = z.object({
  summary: orderSummarySchema,
  productId: z.guid(),
  customerMobile: z.string().nullable(),
  deliveryAddress: z.string().nullable(),
  deliveryPincode: z.string(),
  history: z.array(z.object({ from: orderStatusSchema, to: orderStatusSchema, atUtc: z.string(), by: z.string().nullable(), note: z.string().nullable() })),
  challanUrl: z.string().nullable(),
  challanUploadedAtUtc: z.string().nullable(),
  finish: z.string().nullable().optional(),
});
export type OrderDetail = z.infer<typeof orderDetailSchema>;

/** RequestKindDto: a request the company may send to the platform admin. */
export const requestKindSchema = z.object({ key: z.string(), label: z.string(), recipient: z.string() });
export type RequestKind = z.infer<typeof requestKindSchema>;

export const pagedClientNoticesSchema = pagedSchema(noticeSchema);

export interface ClientListParams {
  search?: string;
  pageNumber?: number;
  pageSize?: number;
}
export interface ClientDealersParams extends ClientListParams {
  brandId?: string;
}
export interface ClientOrdersParams extends ClientListParams {
  route?: OrderRoute;
  status?: OrderStatus;
  overdue?: boolean;
}
export interface ClientEnquiriesParams extends ClientListParams {
  status?: EnquiryStatus;
  openOnly?: boolean;
}
