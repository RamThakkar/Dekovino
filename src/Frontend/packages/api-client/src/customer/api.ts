import type { HttpClient } from '../http';
import type { PageParams } from '../paging';
import { enquirySchema, type Enquiry } from '../client/schemas';
import { pagedInvoices } from '../billing/api';
import { invoicePreferencesSchema, type InvoicePreferences, type TaxInvoiceInput } from '../billing/schemas';
import { designRequestSchema, type DesignLook, type DesignRequest } from '../designs/schemas';
import {
  cartSchema, codeSentSchema, customerOrderSchema, customerPaymentSchema, customerProfileSchema, customerSignInSchema, packagePurchaseSchema, pagedCustomerOrdersSchema,
  paymentQuoteSchema, paymentSessionSchema, wishlistItemSchema,
  type AddressInput, type Cart, type CheckoutInput, type CodeSent, type CustomerOrder, type CustomerPayment, type CustomerProfile, type CustomerSignIn,
  type PackagePurchase, type PaymentQuote, type PaymentSession, type WishlistItem,
} from './schemas';

const enc = encodeURIComponent;

/** The customer's own account and purchases. Sign-in is by a code sent to the mobile number. */
export function createCustomerApi(http: HttpClient) {
  return {
    /** `signInOnly`: the Sign in tab; a number that is not registered gets an error instead of a code. */
    requestCode: async (mobile: string, signInOnly = false): Promise<CodeSent> =>
      codeSentSchema.parse(await http.post<unknown>('/api/customer/auth/code', signInOnly ? { mobile, signInOnly } : { mobile })),
    verifyCode: async (mobile: string, code: string, acceptTerms: boolean): Promise<CustomerSignIn> =>
      customerSignInSchema.parse(await http.post<unknown>('/api/customer/auth/verify', { mobile, code, acceptTerms })),

    profile: async (): Promise<CustomerProfile> => customerProfileSchema.parse(await http.get<unknown>('/api/customer/profile')),
    updateProfile: async (name: string, email: string | null): Promise<CustomerProfile> =>
      customerProfileSchema.parse(await http.put<unknown>('/api/customer/profile', { name, email })),
    addAddress: async (input: AddressInput): Promise<CustomerProfile> => customerProfileSchema.parse(await http.post<unknown>('/api/customer/addresses', input)),
    updateAddress: async (id: string, input: AddressInput): Promise<CustomerProfile> =>
      customerProfileSchema.parse(await http.put<unknown>(`/api/customer/addresses/${enc(id)}`, input)),
    removeAddress: async (id: string): Promise<CustomerProfile> => customerProfileSchema.parse(await http.delete<unknown>(`/api/customer/addresses/${enc(id)}`)),

    wishlist: async (): Promise<WishlistItem[]> => wishlistItemSchema.array().parse(await http.get<unknown>('/api/customer/wishlist')),
    save: async (productId: string): Promise<WishlistItem[]> => wishlistItemSchema.array().parse(await http.put<unknown>(`/api/customer/wishlist/${enc(productId)}`)),
    unsave: async (productId: string): Promise<WishlistItem[]> => wishlistItemSchema.array().parse(await http.delete<unknown>(`/api/customer/wishlist/${enc(productId)}`)),

    cart: async (): Promise<Cart> => cartSchema.parse(await http.get<unknown>('/api/customer/cart')),
    setCartLine: async (productId: string, quantity: number, finish: string | null): Promise<Cart> =>
      cartSchema.parse(await http.put<unknown>(`/api/customer/cart/${enc(productId)}`, { quantity, finish })),
    removeCartLine: async (productId: string): Promise<Cart> => cartSchema.parse(await http.delete<unknown>(`/api/customer/cart/${enc(productId)}`)),
    /** Places one order per design in the cart (each goes to the dealer serving the pincode, or the company). */
    checkout: async (input: CheckoutInput): Promise<CustomerOrder[]> => customerOrderSchema.array().parse(await http.post<unknown>('/api/customer/checkout', input)),

    orders: async (page: PageParams = {}) => pagedCustomerOrdersSchema.parse(await http.get<unknown>('/api/customer/orders', { query: { pageSize: 100, ...page } })),
    order: async (id: string): Promise<CustomerOrder> => customerOrderSchema.parse(await http.get<unknown>(`/api/customer/orders/${enc(id)}`)),
    paymentQuote: async (id: string, promoCode?: string): Promise<PaymentQuote> =>
      paymentQuoteSchema.parse(await http.get<unknown>(`/api/customer/orders/${enc(id)}/payment`, { query: promoCode ? { promoCode } : {} })),
    payOrder: async (id: string, promoCode: string | null, acceptTerms: boolean, invoice: TaxInvoiceInput | null = null): Promise<PaymentSession> =>
      paymentSessionSchema.parse(await http.post<unknown>(`/api/customer/orders/${enc(id)}/payment`, { promoCode, acceptTerms, invoice })),
    payment: async (id: string): Promise<CustomerPayment> => customerPaymentSchema.parse(await http.get<unknown>(`/api/customer/payments/${enc(id)}`)),
    verifyPayment: async (id: string, gatewayOrderId: string, gatewayPaymentId: string, signature: string): Promise<CustomerPayment> =>
      customerPaymentSchema.parse(await http.post<unknown>(`/api/customer/payments/${enc(id)}/verify`, { gatewayOrderId, gatewayPaymentId, signature })),

    enquiries: async (): Promise<Enquiry[]> => enquirySchema.array().parse(await http.get<unknown>('/api/customer/enquiries')),
    askAboutProduct: async (productId: string, question: string, contactConsent: boolean): Promise<Enquiry> =>
      enquirySchema.parse(await http.post<unknown>('/api/customer/enquiries', { productId, question, contactConsent })),

    packagePurchases: async (): Promise<PackagePurchase[]> => packagePurchaseSchema.array().parse(await http.get<unknown>('/api/customer/packages')),
    buyPackage: async (id: string, invoice: TaxInvoiceInput | null = null): Promise<PaymentSession> =>
      paymentSessionSchema.parse(await http.post<unknown>(`/api/customer/packages/${enc(id)}/purchase`, { invoice })),
    /** My tax invoices; relatedId: the invoice of one order or package purchase. */
    invoices: async (params: { relatedId?: string } & PageParams = {}) =>
      pagedInvoices.parse(await http.get<unknown>('/api/customer/invoices', { query: { pageSize: 100, ...params } })),
    invoicePdf: (id: string) => http.getBlob(`/api/customer/invoices/${enc(id)}/pdf`),
    invoicePreferences: async (): Promise<InvoicePreferences> => invoicePreferencesSchema.parse(await http.get<unknown>('/api/customer/invoices/preferences')),
    designRequests: async (): Promise<DesignRequest[]> => designRequestSchema.array().parse(await http.get<unknown>('/api/customer/design-requests')),
    requestDesign: async (input: { packageId: string; title: string; brief: string | null; referenceImageUploadKey: string | null }): Promise<DesignRequest> =>
      designRequestSchema.parse(await http.post<unknown>('/api/customer/design-requests', input)),

    /** Versions of a returned room: the design on each hotspot (replaces them). */
    saveLooks: async (id: string, looks: DesignLook[]): Promise<DesignRequest> =>
      designRequestSchema.parse(await http.put<unknown>(`/api/customer/design-requests/${enc(id)}/looks`, { looks })),

    sendFeedback: async (topic: string, note: string) => http.post<unknown>('/api/customer/requests/feedback', { topic, note }),
    exportData: () => http.getBlob('/api/customer/requests/data/export'),
    requestData: async (kind: 'Copy' | 'Delete', note: string | null) => http.post<unknown>('/api/customer/requests/data', { kind, note }),
  };
}
export type CustomerApi = ReturnType<typeof createCustomerApi>;
