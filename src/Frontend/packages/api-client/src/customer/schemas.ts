import { z } from 'zod';
import { enquirySchema, orderStatusSchema } from '../client/schemas';
import { designRequestSchema } from '../designs/schemas';
import { pagedSchema } from '../paging';

/** The signed-in customer (end user): sign-in by mobile code, account, cart, orders, payments. */
export const codeSentSchema = z.object({ mobile: z.string(), expiresAtUtc: z.string(), resendAfterSeconds: z.number() });
export type CodeSent = z.infer<typeof codeSentSchema>;

export const customerSignInSchema = z.object({
  accessToken: z.string(),
  accessTokenExpiresAtUtc: z.string(),
  refreshToken: z.string(),
  refreshTokenExpiresAtUtc: z.string(),
  isNewCustomer: z.boolean(),
  profileComplete: z.boolean(),
  termsVersion: z.string(),
});
export type CustomerSignIn = z.infer<typeof customerSignInSchema>;

export const customerAddressSchema = z.object({
  id: z.guid(), label: z.string().nullable(), recipientName: z.string(), recipientMobile: z.string(), line: z.string(),
  city: z.string().nullable(), state: z.string().nullable(), pincode: z.string(), isDefault: z.boolean(),
});
export type CustomerAddress = z.infer<typeof customerAddressSchema>;

export const customerProfileSchema = z.object({
  userId: z.guid(), mobile: z.string(), name: z.string().nullable(), email: z.string().nullable(), profileComplete: z.boolean(),
  termsVersion: z.string(), termsAcceptedAtUtc: z.string(), addresses: z.array(customerAddressSchema),
});
export type CustomerProfile = z.infer<typeof customerProfileSchema>;

export interface AddressInput {
  label: string | null;
  recipientName: string;
  recipientMobile: string;
  line: string;
  city: string | null;
  state: string | null;
  pincode: string;
  isDefault: boolean;
}

export const wishlistItemSchema = z.object({
  productId: z.guid(), name: z.string(), designCode: z.string(), brandName: z.string(), thumbnailUrl: z.string(), isAvailable: z.boolean(), addedAtUtc: z.string(),
});
export type WishlistItem = z.infer<typeof wishlistItemSchema>;

export const cartLineSchema = z.object({
  productId: z.guid(), name: z.string(), designCode: z.string(), brandName: z.string(), thumbnailUrl: z.string(), finishes: z.array(z.string()),
  finish: z.string().nullable(), quantity: z.number(), isAvailable: z.boolean(),
});
export type CartLine = z.infer<typeof cartLineSchema>;
export const cartSchema = z.object({ lines: z.array(cartLineSchema), designCount: z.number(), itemCount: z.number() });
export type Cart = z.infer<typeof cartSchema>;

export const customerOrderSchema = z.object({
  id: z.guid(),
  code: z.string(),
  status: orderStatusSchema,
  awaiting: z.enum(['None', 'Dealer', 'Client', 'Customer']),
  route: z.enum(['Dealer', 'Direct']),
  productId: z.guid(),
  productName: z.string(),
  designCode: z.string(),
  brandName: z.string().nullable(),
  finish: z.string().nullable(),
  quantity: z.number(),
  confirmedQuantity: z.number().nullable(),
  deliveryDays: z.number().nullable(),
  total: z.number().nullable(),
  promoCode: z.string().nullable(),
  discountAmount: z.number().nullable(),
  amountPaid: z.number().nullable(),
  currency: z.string(),
  recipientName: z.string(),
  recipientMobile: z.string().nullable(),
  deliveryAddress: z.string(),
  deliveryPincode: z.string(),
  placedAtUtc: z.string(),
  statusChangedAtUtc: z.string(),
  history: z.array(z.object({ from: orderStatusSchema, to: orderStatusSchema, atUtc: z.string(), by: z.string().nullable(), note: z.string().nullable() })),
  challanUrl: z.string().nullable(),
  needsReconfirmation: z.boolean().default(false),
  confirmationExpiresAtUtc: z.string().nullable().default(null),
});
export type CustomerOrder = z.infer<typeof customerOrderSchema>;
export const pagedCustomerOrdersSchema = pagedSchema(customerOrderSchema);

export const paymentQuoteSchema = z.object({
  orderId: z.guid(), confirmedQuantity: z.number(), deliveryDays: z.number(), total: z.number(), promoCode: z.string().nullable(),
  discount: z.number(), payable: z.number(), currency: z.string(),
  offers: z.array(z.object({ code: z.string(), discountType: z.string(), discountValue: z.number(), condition: z.string().nullable(), validTill: z.string() })),
});
export type PaymentQuote = z.infer<typeof paymentQuoteSchema>;

/** PaymentSessionDto: open the gateway's checkout with `checkoutData`. */
export const paymentSessionSchema = z.object({
  paymentId: z.guid(), code: z.string(), gateway: z.string(), gatewayOrderId: z.string(), amount: z.number(), currency: z.string(),
  checkoutData: z.record(z.string(), z.string()), expiresAtUtc: z.string().nullable(),
});
export type PaymentSession = z.infer<typeof paymentSessionSchema>;

export const customerPaymentSchema = z.object({
  id: z.guid(), code: z.string(), purpose: z.string(), relatedId: z.guid(), reference: z.string(), amount: z.number(), currency: z.string(),
  status: z.enum(['Pending', 'Paid', 'Failed', 'Refunded']), gateway: z.string(), method: z.string().nullable(), failureReason: z.string().nullable(),
  createdAtUtc: z.string(), paidAtUtc: z.string().nullable(),
});
export type CustomerPayment = z.infer<typeof customerPaymentSchema>;

export const packagePurchaseSchema = z.object({
  id: z.guid(), packageId: z.guid(), packageName: z.string(), price: z.number(), currency: z.string(), purchasedAtUtc: z.string(),
  validUntil: z.string(), usedAtUtc: z.string().nullable(), isUsable: z.boolean(),
});
export type PackagePurchase = z.infer<typeof packagePurchaseSchema>;

export { enquirySchema as customerEnquirySchema, designRequestSchema as customerDesignRequestSchema };

export interface CheckoutInput {
  addressId: string | null;
  address: { recipientName: string; recipientMobile: string; line: string; city: string | null; state: string | null; pincode: string } | null;
  acceptTerms: boolean;
}
