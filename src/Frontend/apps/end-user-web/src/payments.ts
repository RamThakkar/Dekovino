import type { CustomerApi, CustomerPayment, PaymentSession } from "@dekovino/api-client"

interface RazorpayResponse {
  razorpay_payment_id: string
  razorpay_order_id: string
  razorpay_signature: string
}

interface RazorpayCheckout {
  open(): void
  on(event: "payment.failed", handler: (response: { error?: { description?: string } }) => void): void
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayCheckout
  }
}

const RAZORPAY_SCRIPT = "https://checkout.razorpay.com/v1/checkout.js"
let razorpayScript: Promise<void> | undefined

function loadRazorpay(): Promise<void> {
  if (window.Razorpay) return Promise.resolve()
  razorpayScript ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement("script")
    script.src = RAZORPAY_SCRIPT
    script.async = true
    script.onload = () => resolve()
    script.onerror = () => { razorpayScript = undefined; reject(new Error("The payment window could not be loaded. Check your connection and try again.")) }
    document.head.append(script)
  })
  return razorpayScript
}

/** The customer closed the payment window without paying. */
export class PaymentCancelled extends Error {
  constructor() { super("Payment cancelled. You can pay whenever you're ready.") }
}

/** The gateway that only exists in Development, CI and local staging (never in Production). */
export const isTestGateway = (session: Pick<PaymentSession, "gateway">) => session.gateway.toLowerCase() === "fake"

// The Fake gateway's development secret (appsettings.Development.json and LocalStaging):
// it signs a test checkout so the whole flow can be tried without a real gateway.
const TEST_GATEWAY_SECRET = "dev-only-fake-gateway-secret"

async function signTestCheckout(orderId: string, paymentId: string) {
  if (!crypto.subtle) throw new Error("Test payments need a secure (https or localhost) address.")
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(TEST_GATEWAY_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"])
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${orderId}|${paymentId}`))
  return [...new Uint8Array(signature)].map(byte => byte.toString(16).padStart(2, "0")).join("")
}

let paying = false

/**
 * One payment at a time for the whole app: a second tap while a payment is starting or its
 * window is open does nothing (undefined), so a double tap can't open two checkouts.
 */
export async function payOnce<T>(work: () => Promise<T>): Promise<T | undefined> {
  if (paying) return undefined
  paying = true
  try {
    return await work()
  } finally {
    paying = false
  }
}

/**
 * Takes the payment for a session the API opened: Razorpay's checkout window, then the API
 * checks the signature and marks the order or package paid. The test gateway is completed
 * straight away with a signed test result.
 */
export async function completePayment(api: CustomerApi, session: PaymentSession): Promise<CustomerPayment> {
  if (isTestGateway(session)) {
    const paymentId = `fake_pay_${crypto.randomUUID().replaceAll("-", "")}`
    return api.verifyPayment(session.paymentId, session.gatewayOrderId, paymentId, await signTestCheckout(session.gatewayOrderId, paymentId))
  }

  await loadRazorpay()
  const Razorpay = window.Razorpay
  if (!Razorpay) throw new Error("The payment window could not be loaded.")
  const data = session.checkoutData
  const result = await new Promise<RazorpayResponse>((resolve, reject) => {
    const checkout = new Razorpay({
      key: data.keyId,
      order_id: data.orderId ?? session.gatewayOrderId,
      amount: Number(data.amount),
      currency: data.currency ?? session.currency,
      name: data.name ?? "DEKOVINO",
      description: data.description,
      prefill: { name: data.prefillName, email: data.prefillEmail, contact: data.prefillContact },
      theme: { color: "#1e3b30" },
      handler: resolve,
      modal: { ondismiss: () => reject(new PaymentCancelled()) },
    })
    checkout.on("payment.failed", response => reject(new Error(response.error?.description ?? "The payment did not go through.")))
    checkout.open()
  })
  return api.verifyPayment(session.paymentId, result.razorpay_order_id, result.razorpay_payment_id, result.razorpay_signature)
}
