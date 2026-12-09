import { z } from 'zod';

/** PackageDto: a custom-design package customers can buy. */
export const packageSchema = z.object({
  id: z.guid(),
  code: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  price: z.number(),
  currency: z.string(),
  validityDays: z.number(),
  isActive: z.boolean(),
});
export type Package = z.infer<typeof packageSchema>;

/** SavePackageRequest. */
export interface PackageInput {
  name: string;
  description: string | null;
  price: number;
  validityDays: number;
  isActive: boolean;
}

export const paymentStatusSchema = z.enum(['Pending', 'Paid', 'Failed']);
export type PaymentStatus = z.infer<typeof paymentStatusSchema>;

/** PaymentDto: one online payment through the gateway (a customer order or a design package). */
export const paymentSchema = z.object({
  id: z.guid(),
  code: z.string(),
  purpose: z.string(),
  relatedId: z.guid(),
  reference: z.string(),
  amount: z.number(),
  currency: z.string(),
  status: paymentStatusSchema,
  gateway: z.string(),
  method: z.string().nullable(),
  failureReason: z.string().nullable(),
  createdAtUtc: z.string(),
  paidAtUtc: z.string().nullable(),
});
export type Payment = z.infer<typeof paymentSchema>;

/** The order billing queue's filter (BillingFilter). */
export type BillingQueueFilter = 'All' | 'QuotesPending' | 'PaymentActivity';

/** All paid online payments: how many, and the amount collected. */
export const paymentSummarySchema = z.object({ paidCount: z.number(), collected: z.number(), currency: z.string() });
export type PaymentSummary = z.infer<typeof paymentSummarySchema>;
