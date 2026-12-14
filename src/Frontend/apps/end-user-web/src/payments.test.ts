import { afterEach, describe, expect, it, vi } from "vitest"
import type { CustomerApi, PaymentSession } from "@dekovino/api-client"
import { completePayment, PaymentCancelled, PaymentFailed, payOnce } from "./payments"

describe("payOnce", () => {
  it("ignores a second tap while a payment is still starting or open", async () => {
    let release: (value: string) => void = () => undefined
    let started = 0
    const work = () => { started++; return new Promise<string>(resolve => { release = resolve }) }

    const first = payOnce(work)
    const second = payOnce(work)
    expect(await second).toBeUndefined()
    release("paid")
    expect(await first).toBe("paid")
    expect(started).toBe(1)
  })

  it("allows the next payment once the first has finished, even when it failed", async () => {
    const failed = await payOnce(() => Promise.reject(new Error("declined"))).catch((error: unknown) => error)
    expect((failed as Error).message).toBe("declined")
    expect(await payOnce(() => Promise.resolve("paid"))).toBe("paid")
  })
})


/** A stand-in for Razorpay's window: the test decides what the customer does inside it. */
function fakeRazorpay(script: (window: { fail(description?: string): void; pay(): void; close(): void }) => void) {
  class Checkout {
    private failed?: (response: { error?: { description?: string } }) => void
    private readonly options: Record<string, unknown>
    constructor(options: Record<string, unknown>) { this.options = options }
    on(_event: "payment.failed", handler: (response: { error?: { description?: string } }) => void) { this.failed = handler }
    open() {
      const modal = this.options.modal as { ondismiss: () => void }
      const handler = this.options.handler as (response: Record<string, string>) => void
      script({
        fail: description => this.failed?.({ error: { description } }),
        pay: () => handler({ razorpay_payment_id: "pay_1", razorpay_order_id: "order_1", razorpay_signature: "sig" }),
        close: () => modal.ondismiss(),
      })
    }
  }
  window.Razorpay = Checkout as unknown as typeof window.Razorpay
}

const session = {
  gateway: "Razorpay", paymentId: "p1", gatewayOrderId: "order_1", currency: "INR",
  checkoutData: { keyId: "rzp_test_x", amount: "100", orderId: "order_1" },
} as unknown as PaymentSession

describe("completePayment with the Razorpay window", () => {
  afterEach(() => { delete window.Razorpay })

  it("says why the payment failed once the customer closes the window", async () => {
    fakeRazorpay(w => { w.fail("International cards are not supported."); w.close() })
    const verify = vi.fn()
    const error = await completePayment({ verifyPayment: verify } as unknown as CustomerApi, session).catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(PaymentFailed)
    expect((error as Error).message).toContain("International cards are not supported")
    expect(verify).not.toHaveBeenCalled()
  })

  it("keeps waiting after a failed try, so a retry that succeeds in the same window is confirmed", async () => {
    fakeRazorpay(w => { w.fail("Payment failed"); w.pay() })
    const verify = vi.fn().mockResolvedValue({ status: "Paid" })
    const paid = await completePayment({ verifyPayment: verify } as unknown as CustomerApi, session)
    expect(paid).toEqual({ status: "Paid" })
    expect(verify).toHaveBeenCalledWith("p1", "order_1", "pay_1", "sig")
  })

  it("is just a cancel when the window is closed without any failed try", async () => {
    fakeRazorpay(w => w.close())
    const error = await completePayment({ verifyPayment: vi.fn() } as unknown as CustomerApi, session).catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(PaymentCancelled)
  })
})
