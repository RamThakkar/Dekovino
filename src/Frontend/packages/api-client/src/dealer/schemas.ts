import { z } from 'zod';
import { partnerStatusSchema } from '../client/schemas';

const brandRefSchema = z.object({ id: z.guid(), code: z.string(), name: z.string() });

/** DealerDetailDto: the signed-in dealer's own record (GET /api/dealer/profile). */
export const dealerProfileSchema = z.object({
  id: z.guid(),
  code: z.string(),
  clientId: z.guid(),
  name: z.string(),
  mobile: z.string(),
  email: z.string().nullable(),
  referenceCode: z.string().nullable(),
  address: z.string().nullable(),
  gst: z.string().nullable(),
  brands: z.array(brandRefSchema),
  servicePincodes: z.array(z.string()),
  status: partnerStatusSchema,
  onboardedOn: z.string(),
  accessValidTill: z.string().nullable(),
  isAccessExpired: z.boolean(),
  hasSignIn: z.boolean(),
  idProofUrl: z.string().nullable(),
  createdAtUtc: z.string(),
  lastReminderAtUtc: z.string().nullable(),
  activeBrandIds: z.array(z.guid()),
});
export type DealerProfile = z.infer<typeof dealerProfileSchema>;

/** Which orders a dealer sees: new requests, paid orders to fulfil, or delivered ones. */
export type DealerOrderStage = 'Requests' | 'Fulfilment' | 'Completed';

export interface ConfirmDealerOrderInput {
  quantity: number;
  deliveryDays: number;
  /** Needed only while the order has no quoted price. */
  total?: number;
}
