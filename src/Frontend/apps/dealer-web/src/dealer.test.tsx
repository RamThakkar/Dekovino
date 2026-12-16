import { describe, expect, it, http, HttpResponse, screen, setupMockServer } from "@dekovino/testing"
import { fixtures, renderInApp, testApiBaseUrl as api } from "@dekovino/app-shell/testing"
import { ThemeProvider } from "@dekovino/app-shell"
import type { OrderDetail, OrderSummary } from "@dekovino/api-client"
import { Access } from "./access"
import { Orders } from "./orders"
import { DealerSignIn, normalizeMobile } from "./sign-in"

const dealerUser = fixtures.user({
  email: "shree@sample.dekovino.local", fullName: "Mahesh Shah", roles: ["Dealer"], tenantId: "1a2b3c4d-5e6f-0718-293a-4b5c6d7e8f01",
  permissions: ["Dealer.Workspace.View", "Dealer.Brands.Edit", "Dealer.Orders.Edit"],
})
const id = (n: number) => `1a2b3c4d-5e6f-0718-293a-4b5c6d7e8f${String(n).padStart(2, "0")}`
const paged = <T,>(items: T[]) => ({ items, totalCount: items.length, pageNumber: 1, pageSize: 100, totalPages: 1 })
const server = setupMockServer()
const signedIn = () => ({ accessToken: fixtures.tokens().accessToken })

function order(overrides: Partial<OrderSummary> = {}): OrderSummary {
  return {
    id: id(10), code: "ORD-0042", route: "Dealer", client: { id: id(1), code: "CLI-0001", name: "Alpha Laminates" }, dealer: { id: id(2), code: "DLR-0001", name: "Shree" },
    customerName: null, productName: "Ivory Travertine", designCode: "RS-044", brandName: "Royale Studio", quantity: 12,
    total: 24680, currency: "INR", isQuotePending: false, status: "Placed", awaiting: "Dealer", isOverdue: false, isPaid: false,
    placedAtUtc: "2026-12-01T09:00:00Z", statusChangedAtUtc: "2026-12-01T09:00:00Z", confirmedQuantity: null, deliveryDays: null, lastReminderAtUtc: null,
    ...overrides,
  }
}
const detail = (summary: OrderDetail["summary"]): OrderDetail => ({ summary, productId: id(20), customerMobile: null, deliveryAddress: null, deliveryPincode: "380009", history: [], challanUrl: null, challanUploadedAtUtc: null, finish: "Suede" })

describe("Dealer sign-in", () => {
  it("asks for the mobile number and sends it to the API", async () => {
    let sent: unknown
    server.use(http.post(`${api}/api/auth/login`, async ({ request }) => { sent = await request.json(); return HttpResponse.json({ title: "Unauthorized", status: 401 }, { status: 401 }) }))
    const { user } = renderInApp(<ThemeProvider storageKey="dk-dealer-theme-test" defaultTheme="light"><DealerSignIn /></ThemeProvider>)
    await user.type(screen.getByLabelText("Login ID (Mobile No.)"), "9000000000")
    await user.type(screen.getByLabelText("Password", { exact: true }), "Wrong-Password-1")
    await user.click(screen.getByRole("button", { name: "Sign in securely" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("The mobile number or password is incorrect.")
    expect(sent).toMatchObject({ mobile: "+919000000000", password: "Wrong-Password-1" })
  })
})

describe("Mobile number typing", () => {
  it("accepts the common ways of typing a number and sends +91XXXXXXXXXX", () => {
    for (const typed of ["9000000001", "09000000001", "90000 00001", "91 90000 00001", "919000000001", "+919000000001", "+91 90000-00001"]) expect(normalizeMobile(typed)).toBe("+919000000001")
    expect(normalizeMobile("+441234567890")).toBe("+441234567890")
  })
})

describe("Buy order requests", () => {
  it("lists the requests and confirms the available quantity and delivery days", async () => {
    let confirmed: unknown
    server.use(
      http.get(`${api}/api/auth/me`, () => HttpResponse.json(dealerUser)),
      http.get(`${api}/api/dealer/orders`, () => HttpResponse.json(paged([order()]))),
      http.get(`${api}/api/dealer/orders/:id`, () => HttpResponse.json(detail(order()))),
      http.post(`${api}/api/dealer/orders/:id/confirm`, async ({ request }) => { confirmed = await request.json(); return HttpResponse.json(detail(order({ status: "Confirmed", confirmedQuantity: 12, deliveryDays: 3 }))) }),
    )
    const { user } = renderInApp(<Orders stage="Requests" selected={null} />, signedIn())
    expect(await screen.findByText(/ORD-0042 · Ivory Travertine/)).toBeInTheDocument()

    const opened = renderInApp(<Orders stage="Requests" selected={id(10)} />, signedIn())
    await opened.user.type(await screen.findByLabelText("Expected delivery days"), "31")
    await opened.user.click(screen.getByRole("button", { name: "Confirm availability" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("from 1 to 30 days")
    await opened.user.clear(screen.getByLabelText("Expected delivery days"))
    await opened.user.type(screen.getByLabelText("Expected delivery days"), "3")
    await opened.user.click(screen.getByRole("button", { name: "Confirm availability" }))
    expect(await screen.findByText("ORD-0042 confirmed. The customer can pay now.")).toBeInTheDocument()
    expect(confirmed).toEqual({ quantity: 12, deliveryDays: 3 })
    expect(user).toBeDefined()
  })
})

describe("Access & brands", () => {
  it("switches a brand on", async () => {
    let active = false
    const profile = () => ({ id: id(2), code: "DLR-0001", clientId: id(1), name: "Shree Laminates", mobile: "+919820011001", email: null, referenceCode: null, address: null, gst: null,
      brands: [{ id: id(50), code: "BRD-0001", name: "Royale Studio" }], servicePincodes: ["380009"], status: "Active", onboardedOn: "2026-01-01", accessValidTill: null, isAccessExpired: false,
      hasSignIn: true, idProofUrl: null, createdAtUtc: "2026-01-01T00:00:00Z", lastReminderAtUtc: null, activeBrandIds: active ? [id(50)] : [] })
    server.use(
      http.get(`${api}/api/auth/me`, () => HttpResponse.json(dealerUser)),
      http.get(`${api}/api/dealer/profile`, () => HttpResponse.json(profile())),
      http.put(`${api}/api/dealer/brands/:brandId`, () => { active = true; return HttpResponse.json(profile()) }),
    )
    const { user } = renderInApp(<Access />, signedIn())
    const toggle = await screen.findByRole("switch", { name: "Royale Studio active" })
    expect(toggle).toHaveAttribute("aria-checked", "false")
    await user.click(toggle)
    expect(await screen.findByText("Royale Studio is active.")).toBeInTheDocument()
    expect(screen.getByRole("switch", { name: "Royale Studio active" })).toHaveAttribute("aria-checked", "true")
  })
})
