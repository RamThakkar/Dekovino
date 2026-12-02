import { z } from 'zod';

/**
 * Zod schemas mirror the backend contracts. They validate responses at the
 * boundary (so bad data fails loudly near the network edge) and derive the
 * TypeScript types used across the app. When OpenAPI client generation is wired
 * in a later stage, these hand-written schemas for generated endpoints can be
 * replaced; the shape stays identical to the backend ServiceablePincodeDto.
 */

export const serviceablePincodeSchema = z.object({
  id: z.string().uuid(),
  code: z.string(),
  region: z.string(),
  isServiceable: z.boolean(),
  createdAtUtc: z.string(),
});
export type ServiceablePincode = z.infer<typeof serviceablePincodeSchema>;

export const pagedPincodesSchema = z.object({
  items: z.array(serviceablePincodeSchema),
  totalCount: z.number(),
  pageNumber: z.number(),
  pageSize: z.number(),
  totalPages: z.number(),
});
export type PagedPincodes = z.infer<typeof pagedPincodesSchema>;

/** Request validation (matches RegisterPincodeRequestValidator on the backend). */
export const registerPincodeSchema = z.object({
  code: z
    .string()
    .regex(/^[1-9][0-9]{5}$/, 'Pincode must be a 6-digit code not starting with 0.'),
  region: z.string().min(1, 'Region is required.').max(100, 'Region must be 100 characters or fewer.'),
  isServiceable: z.boolean(),
});
export type RegisterPincodeInput = z.infer<typeof registerPincodeSchema>;

export interface SearchPincodesParams {
  region?: string;
  serviceableOnly?: boolean;
  search?: string;
  pageNumber?: number;
  pageSize?: number;
}
