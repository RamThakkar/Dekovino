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

/** Refunded: paid twice for the same thing; the extra payment was given back automatically. */
export const paymentStatusSchema = z.enum(['Pending', 'Paid', 'Failed', 'Refunded']);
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
  customerName: z.string().nullable().optional(),
});
export type Payment = z.infer<typeof paymentSchema>;

/** The order billing queue's filter (BillingFilter). */
export type BillingQueueFilter = 'All' | 'QuotesPending' | 'PaymentActivity' | 'Paid' | 'AwaitingPayment' | 'DueOnDelivery' | 'Failed' | 'Cancelled';

/** All paid online payments: how many, and the amount collected. */
export const paymentSummarySchema = z.object({ paidCount: z.number(), collected: z.number(), currency: z.string() });
export type PaymentSummary = z.infer<typeof paymentSummarySchema>;

/** InvoiceKind: Consumer (B2C) or Business (B2B, with the buyer's GSTIN). */
export const invoiceKindSchema = z.enum(['Consumer', 'Business']);
export type InvoiceKind = z.infer<typeof invoiceKindSchema>;

/** InvoiceDto: a tax invoice issued for a paid payment. */
export const invoiceSchema = z.object({
  id: z.guid(),
  number: z.string(),
  invoiceDate: z.string(),
  kind: invoiceKindSchema,
  purpose: z.string(),
  relatedId: z.guid(),
  reference: z.string(),
  paymentCode: z.string(),
  buyerName: z.string(),
  buyerCompany: z.string().nullable(),
  buyerGstin: z.string().nullable(),
  placeOfSupply: z.string(),
  placeOfSupplyName: z.string(),
  taxableValue: z.number(),
  cgst: z.number(),
  sgst: z.number(),
  igst: z.number(),
  total: z.number(),
  currency: z.string(),
  issuedAtUtc: z.string(),
});
export type Invoice = z.infer<typeof invoiceSchema>;

/** InvoicePreferencesDto: what the customer used on their last invoices. */
export const invoicePreferencesSchema = z.object({
  stateCode: z.string().nullable(),
  companyName: z.string().nullable(),
  gstin: z.string().nullable(),
  billingAddress: z.string().nullable(),
});
export type InvoicePreferences = z.infer<typeof invoicePreferencesSchema>;

/** TaxInvoiceDetails: the customer's choices for the tax invoice (state; business name, GSTIN and address). */
export interface TaxInvoiceInput {
  stateCode: string | null;
  companyName: string | null;
  gstin: string | null;
  billingAddress: string | null;
}
