import { z } from 'zod';
import { clientBrandSchema, clientDealerDetailSchema, clientDealerSchema, clientProfileSchema, partnerStatusSchema } from '../client/schemas';
import { pagedSchema } from '../paging';

/** Super Admin client and dealer management (/api/partners/*). The detail shapes are shared with the client portal. */

/** ClientSummaryDto. */
export const clientSummarySchema = z.object({
  id: z.guid(),
  code: z.string(),
  name: z.string(),
  email: z.string().nullable(),
  status: partnerStatusSchema,
  onboardedOn: z.string(),
  accessValidTill: z.string().nullable(),
  isAccessExpired: z.boolean(),
  dealerCount: z.number(),
});
export type ClientSummary = z.infer<typeof clientSummarySchema>;
export const pagedClientSummariesSchema = pagedSchema(clientSummarySchema);

/** ClientDetailDto (same as the client portal's profile). */
export const clientDetailSchema = clientProfileSchema;
export type ClientDetail = z.infer<typeof clientDetailSchema>;

export const dealerSummarySchema = clientDealerSchema;
export type DealerSummary = z.infer<typeof dealerSummarySchema>;
export const pagedDealerSummariesSchema = pagedSchema(dealerSummarySchema);
export const dealerDetailSchema = clientDealerDetailSchema;
export type DealerDetail = z.infer<typeof dealerDetailSchema>;

export const brandSchema = clientBrandSchema;
export type Brand = z.infer<typeof brandSchema>;

/** ImportResult. */
export const importResultSchema = z.object({ created: z.number(), codes: z.array(z.string()) });
export type ImportResult = z.infer<typeof importResultSchema>;

/** OnboardClientRequest / UpdateClientRequest. Dates are yyyy-MM-dd. */
export interface ClientInput {
  name: string;
  email: string;
  gst: string | null;
  enquiryMobile: string | null;
  salesMobile: string | null;
  onboardedOn: string;
  accessValidTill: string | null;
  idProofUploadKey: string | null;
}
export interface OnboardClientInput extends ClientInput {
  /** Creates the company's sign-in when set. */
  password: string | null;
}
export interface UpdateClientInput extends ClientInput {
  removeIdProof?: boolean;
}

/** OnboardDealerRequest / UpdateDealerRequest. */
export interface DealerInput {
  name: string;
  mobile: string;
  email: string | null;
  referenceCode: string | null;
  address: string | null;
  gst: string | null;
  brandIds: string[];
  servicePincodes: string[];
  onboardedOn: string;
  accessValidTill: string | null;
  idProofUploadKey: string | null;
}
export interface OnboardDealerInput extends DealerInput {
  password: string | null;
}
export interface UpdateDealerInput extends DealerInput {
  removeIdProof?: boolean;
}

/** ClientImportRow / DealerImportRow. */
export interface ClientImportRow {
  name: string;
  email: string;
  gst: string | null;
  enquiryMobile: string | null;
  salesMobile: string | null;
  onboardedOn: string | null;
  accessValidTill: string | null;
}
export interface DealerImportRow {
  name: string;
  brands: string[];
  mobile: string;
  email: string | null;
  referenceCode: string | null;
  address: string | null;
  gst: string | null;
  servicePincodes: string[];
  onboardedOn: string | null;
  accessValidTill: string | null;
}

export interface PartnerSearchParams {
  search?: string;
  status?: 'PendingActivation' | 'Active' | 'Revoked';
  brandId?: string;
  pageNumber?: number;
  pageSize?: number;
}
