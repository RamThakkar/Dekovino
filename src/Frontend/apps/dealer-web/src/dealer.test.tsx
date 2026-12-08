import { afterEach, describe, expect, it, http, HttpResponse, screen, setupMockServer } from "@dekovino/testing"
import { fixtures, renderInApp, testApiBaseUrl as api } from "@dekovino/app-shell/testing"
import type { DealerProfile, OrderDetail, OrderSummary } from "@dekovino/api-client"
import { OrdersScreen } from "./orders"
import { ActivateBrands } from "./screens"

const dealer = fixtures.user({ email: "", fullName: "Shree Laminates", roles: ["Dealer"], permissions: ["Dealer.Workspace.View", "Dealer.Orders.Edit", "Dealer.Brands.Edit"] })
const signedIn = { accessToken: fixtures.tokens().accessToken }
const id = (n: number) => `1a2b3c4d-5e6f-0718-293a-4b5c6d7e8f${String(n).padStart(2, "0")}`
const paged = <T,>(items: T[]) => ({ items, totalCount: items.length, pageNumber: 1, pageSize: 100, totalPages: 1 })
const server = setupMockServer()
afterEach(() => { history.replaceState(null, "", "/") })

const brand = { id: id(31), code: "BRD-001", name: "Alpha Gloss" }
function profile(overrides: Partial<DealerProfile> = {}): DealerProfile {
  return {
    id: id(1), code: "DLR-0001", clientId: id(2), name: "Shree Laminates", mobile: "+919820011001", email: null, referenceCode: null, address: "12 MG Road",
    gst: null, brands: [brand], servicePincodes: ["380009"], status: "Active", onboardedOn: "2026-01-10", accessValidTill: "2099-01-10", isAccessExpired: false,
    hasSignIn: true, idProofUrl: null, createdAtUtc: "2026-01-10T09:00:00Z", lastReminderAtUtc: null, activeBrandIds: [brand.id], ...overrides,
  }
}
function summary(overrides: Partial<OrderSummary> = {}): OrderSummary {
  return {
    id: id(10), code: "ORD-0042", route: "Dealer", client: { id: id(2), code: "CLI-0001", name: "Alpha Laminates" }, dealer: { id: id(1), code: "DLR-0001", name: "Shree Laminates" },
    customerName: null, productName: "Woodgrain Oak", designCode: "ALP-001", brandName: "Alpha Gloss", quantity: 12, total: null, currency: "INR", isQuotePending: true,
    status: "Placed", awaiting: "Dealer", isOverdue: true, isPaid: false, placedAtUtc: "2026-11-01T09:00:00Z", statusChangedAtUtc: "2026-11-01T09:00:00Z",
    confirmedQuantity: null, deliveryDays: null, lastReminderAtUtc: null, ...overrides,
  }
}
const detail = (overrides: Partial<OrderSummary> = {}, extra: Partial<OrderDetail> = {}): OrderDetail => ({
  summary: summary(overrides), productId: id(11), customerMobile: null, deliveryAddress: null, deliveryPincode: "380009", history: [],
  challanUrl: null, challanUploadedAtUtc: null, finish: "Matt", ...extra,
})

function backend(initial: OrderDetail, me = profile()) {
  let current = initial
  let account = me
  const calls: string[] = []
  const save = (next: Partial<OrderSummary>, extra: Partial<OrderDetail> = {}) => { current = { ...current, ...extra, summary: { ...current.summary, ...next } }; return HttpResponse.json(current) }
  server.use(
    http.get(`${api}/api/auth/me`, () => HttpResponse.json(dealer)),
    http.get(`${api}/api/dealer/profile`, () => HttpResponse.json(account)),
    http.put(`${api}/api/dealer/brands/:id`, async ({ request, params }) => {
      const { active } = await request.json() as { active: boolean }
      calls.push(`brand ${params.id} ${active}`)
      account = { ...account, activeBrandIds: active ? [String(params.id)] : [] }
      return HttpResponse.json(account)
    }),
    http.get(`${api}/api/dealer/orders`, () => HttpResponse.json(paged([current.summary]))),
    http.get(`${api}/api/dealer/orders/:id`, () => HttpResponse.json(current)),
    http.get(`${api}/api/dealer/overview`, () => HttpResponse.json({ metrics: [{ key: "dealer-need-response", label: "Need response", value: 1, tone: "warning", section: "requests" }], attention: [] })),
    http.get(`${api}/api/me/notifications`, () => HttpResponse.json(paged([]))),
    http.post(`${api}/api/dealer/orders/:id/confirm`, async ({ request }) => {
      const body = await request.json() as { quantity: number; deliveryDays: number; total?: number }
      calls.push(`confirm ${JSON.stringify(body)}`)
      return save({ status: "Confirmed", confirmedQuantity: body.quantity, deliveryDays: body.deliveryDays, total: body.total ?? current.summary.total, isQuotePending: false, awaiting: "Customer" })
    }),
    http.post(`${api}/api/dealer/orders/:id/delivery-today`, () => { calls.push("delivery-today"); return save({ status: "OutForDelivery" }) }),
    http.post(`${api}/api/files/uploads`, async ({ request }) => {
      calls.push(`ticket ${(await request.json() as { purpose: string }).purpose}`)
      return HttpResponse.json({ uploadKey: "tmp/challan-1", url: `${api}/api/files/local/token-1`, method: "PUT", headers: {}, expiresAtUtc: "2099-01-01T00:00:00Z", maxBytes: 2097152 })
    }),
    http.put(`${api}/api/files/local/token-1`, () => new HttpResponse(null, { status: 204 })),
    http.put(`${api}/api/dealer/orders/:id/challan`, async ({ request }) => {
      calls.push(`challan ${JSON.stringify(await request.json())}`)
      return save({ status: "Delivered" }, { challanUrl: `${api}/api/files/local/challan`, challanUploadedAtUtc: "2026-11-05T09:00:00Z" })
    }),
  )
  return calls
}

describe("Buy order requests", () => {
  it("confirms availability; a quote-pending order needs the total first", async () => {
    const calls = backend(detail())
    const { user } = renderInApp(<OrdersScreen section="requests" selected={id(10)} />, signedIn)

    await user.click(await screen.findByRole("button", { name: "Confirm availability" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Enter the total: this order has no quoted price yet.")
    expect(calls).toEqual([])

    await user.clear(screen.getByLabelText("Available quantity"))
    await user.type(screen.getByLabelText("Available quantity"), "10")
    await user.clear(screen.getByLabelText("Expected delivery days"))
    await user.type(screen.getByLabelText("Expected delivery days"), "5")
    await user.type(screen.getByLabelText("Total amount (₹)"), "9600")
    await user.click(screen.getByRole("button", { name: "Confirm availability" }))

    expect(await screen.findByText(/ORD-0042 confirmed: 10 sheets in 5 days/)).toBeInTheDocument()
    expect(await screen.findByText("Waiting for customer payment")).toBeInTheDocument()
    expect(calls).toEqual([`confirm ${JSON.stringify({ quantity: 10, deliveryDays: 5, total: 9600 })}`])
  })

  it("refuses more than 30 delivery days before sending", async () => {
    const calls = backend(detail({ isQuotePending: false, total: 4800 }))
    const { user } = renderInApp(<OrdersScreen section="requests" selected={id(10)} />, signedIn)

    await user.clear(await screen.findByLabelText("Expected delivery days"))
    await user.type(screen.getByLabelText("Expected delivery days"), "45")
    await user.click(screen.getByRole("button", { name: "Confirm availability" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Enter 1–30 delivery days.")
    expect(calls).toEqual([])
  })
})

describe("Pending fulfilment", () => {
  it("shows the paid customer's details, delivers today, then completes with the challan", async () => {
    const paid = detail({ status: "PaymentDone", isPaid: true, isQuotePending: false, total: 9600, customerName: "Neha Joshi", awaiting: "Dealer" }, { customerMobile: "+919900000001", deliveryAddress: "4 Park Street" })
    const calls = backend(paid)
    const { user } = renderInApp(<OrdersScreen section="fulfilment" selected={id(10)} />, signedIn)

    expect(await screen.findByText("4 Park Street")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Order will be delivered today" }))
    expect(await screen.findByText("ORD-0042 is marked for delivery today.")).toBeInTheDocument()

    await user.upload(await screen.findByLabelText("Upload delivery challan"), new File(["%PDF-1.4"], "challan.pdf", { type: "application/pdf" }))
    await user.click(screen.getByRole("button", { name: "Upload and complete order" }))
    expect(await screen.findByText("ORD-0042 is delivered. The challan is saved.")).toBeInTheDocument()
    expect(calls).toEqual(["delivery-today", "ticket delivery-challan", `challan ${JSON.stringify({ uploadKey: "tmp/challan-1" })}`])
  })
})

describe("Brand activation", () => {
  it("asks a dealer with no active brand to switch one on", async () => {
    const calls = backend(detail(), profile({ activeBrandIds: [] }))
    const { user } = renderInApp(<ActivateBrands profile={profile({ activeBrandIds: [] })} />, signedIn)

    expect(screen.getByRole("heading", { name: "Activate your brands." })).toBeInTheDocument()
    await user.click(screen.getByRole("switch", { name: "Activate Alpha Gloss" }))
    expect(await screen.findByText("Alpha Gloss is active: its orders now reach you.")).toBeInTheDocument()
    expect(calls).toEqual([`brand ${brand.id} true`])
  })
})
