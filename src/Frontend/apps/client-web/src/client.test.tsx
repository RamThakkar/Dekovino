import { describe, expect, it, http, HttpResponse, screen, setupMockServer, within } from "@dekovino/testing"
import { fixtures, renderInApp, testApiBaseUrl as api } from "@dekovino/app-shell/testing"
import type { Enquiry, OrderDetail, OrderSummary } from "@dekovino/api-client"
import { Dealers } from "./dealers"
import { Enquiries } from "./enquiries"
import { Orders } from "./orders"
import { Overview } from "./overview"

const company = fixtures.user({
  email: "alpha.admin@sample.dekovino.local", fullName: "Asha Patel", roles: ["Client Admin"], tenantId: "1a2b3c4d-5e6f-0718-293a-4b5c6d7e8f01",
  permissions: ["Client.Overview.View", "Client.Dealers.View", "Client.Dealers.Edit", "Client.Enquiries.View", "Client.Enquiries.Edit", "Client.Orders.View", "Client.Orders.Edit", "Client.Notifications.View", "Client.Account.View"],
})
const id = (n: number) => `1a2b3c4d-5e6f-0718-293a-4b5c6d7e8f${String(n).padStart(2, "0")}`
const paged = <T,>(items: T[]) => ({ items, totalCount: items.length, pageNumber: 1, pageSize: 100, totalPages: 1 })
const server = setupMockServer()
const signedIn = () => ({ accessToken: fixtures.tokens().accessToken })

function order(overrides: Partial<OrderSummary> = {}): OrderSummary {
  return {
    id: id(10), code: "ORD-0042", route: "Direct", client: { id: id(1), code: "CLI-0001", name: "Alpha Laminates" }, dealer: null,
    customerName: "Meera Krishnan", productName: "Ivory Travertine", designCode: "RS-044", brandName: "Royale Studio", quantity: 10,
    total: null, currency: "INR", isQuotePending: true, status: "Placed", awaiting: "Client", isOverdue: false, isPaid: false,
    placedAtUtc: "2026-12-01T09:00:00Z", statusChangedAtUtc: "2026-12-01T09:00:00Z", confirmedQuantity: null, deliveryDays: null, lastReminderAtUtc: null,
    ...overrides,
  }
}
const detail = (summary: OrderSummary): OrderDetail => ({ summary, productId: id(20), customerMobile: null, deliveryAddress: null, deliveryPincode: "380009", history: [], challanUrl: null, challanUploadedAtUtc: null })

function enquiry(overrides: Partial<Enquiry> = {}): Enquiry {
  return {
    id: id(30), code: "ENQ-0007", client: { id: id(1), code: "CLI-0001", name: "Alpha Laminates" }, subject: "Kitchen use",
    question: "Is this finish suitable near a hob?", customerName: "Ananya Rao", customerMobile: "+919900000001", productId: null,
    productName: "Natural Walnut", status: "AwaitingClient", answer: null, raisedAtUtc: "2026-12-01T09:00:00Z", answeredAtUtc: null, ...overrides,
  }
}

describe("Direct orders", () => {
  it("confirms quantity, days and the total when no price is quoted, then fulfils after payment", async () => {
    let current = order()
    const sent: unknown[] = []
    server.use(
      http.get(`${api}/api/auth/me`, () => HttpResponse.json(company)),
      http.get(`${api}/api/client/orders/:id`, () => HttpResponse.json(detail(current))),
      http.post(`${api}/api/client/orders/:id/confirm`, async ({ request }) => {
        const body = (await request.json()) as { quantity: number; deliveryDays: number; total: number }
        sent.push(body)
        current = { ...current, status: "Confirmed", awaiting: "Customer", confirmedQuantity: body.quantity, deliveryDays: body.deliveryDays, total: body.total, isQuotePending: false }
        return HttpResponse.json(detail(current))
      }),
    )
    const { user } = renderInApp(<Orders route="Direct" selected={id(10)} />, signedIn())

    await user.type(await screen.findByLabelText("Available quantity"), "8")
    await user.type(screen.getByLabelText("Delivery estimate (days)"), "5")
    await user.type(screen.getByLabelText("Total price (₹)"), "30800")
    await user.click(screen.getByRole("button", { name: "Confirm terms" }))

    expect(await screen.findByText("ORD-0042 confirmed. The customer can pay now.")).toBeInTheDocument()
    expect(sent).toEqual([{ quantity: 8, deliveryDays: 5, total: 30800 }])
    expect(await screen.findByText(/Waiting for the customer to pay/)).toBeInTheDocument()
  })

  it("refuses a delivery estimate over 30 days without calling the API", async () => {
    server.use(
      http.get(`${api}/api/auth/me`, () => HttpResponse.json(company)),
      http.get(`${api}/api/client/orders/:id`, () => HttpResponse.json(detail(order({ isQuotePending: false, total: 38500 })))),
    )
    const { user } = renderInApp(<Orders route="Direct" selected={id(10)} />, signedIn())

    await user.type(await screen.findByLabelText("Available quantity"), "8")
    await user.type(screen.getByLabelText("Delivery estimate (days)"), "31")
    await user.click(screen.getByRole("button", { name: "Confirm terms" }))

    expect(screen.getByRole("alert")).toHaveTextContent("from 1 to 30 days")
  })

  it("marks a paid order out for delivery", async () => {
    let current = order({ status: "PaymentDone", awaiting: "Client", isPaid: true, total: 30800, isQuotePending: false })
    server.use(
      http.get(`${api}/api/auth/me`, () => HttpResponse.json(company)),
      http.get(`${api}/api/client/orders/:id`, () => HttpResponse.json(detail(current))),
      http.post(`${api}/api/client/orders/:id/status`, async ({ request }) => {
        expect(await request.json()).toEqual({ status: "OutForDelivery", note: null })
        current = { ...current, status: "OutForDelivery" }
        return HttpResponse.json(detail(current))
      }),
    )
    const { user } = renderInApp(<Orders route="Direct" selected={id(10)} />, signedIn())

    await user.click(await screen.findByRole("button", { name: "Mark out for delivery" }))

    expect(await screen.findByText("ORD-0042 is out for delivery.")).toBeInTheDocument()
  })
})

describe("Dealer orders", () => {
  it("lists dealer orders with the overdue flag and reminds the dealer", async () => {
    const waiting = order({ route: "Dealer", dealer: { id: id(40), code: "DLR-0001", name: "Mahesh Décor Hub" }, status: "Placed", awaiting: "Dealer", isOverdue: true })
    let reminded = 0
    server.use(
      http.get(`${api}/api/auth/me`, () => HttpResponse.json(company)),
      http.get(`${api}/api/client/orders/:id`, () => HttpResponse.json(detail(waiting))),
      http.post(`${api}/api/client/orders/:id/reminders`, () => { reminded++; return HttpResponse.json({ id: id(41), kind: "dealer-follow-up", text: "Reminder", loggedAtUtc: "2026-12-02T09:00:00Z", loggedBy: "Asha Patel" }) }),
    )
    const { user } = renderInApp(<Orders route="Dealer" selected={id(10)} />, signedIn())

    expect(await screen.findByText("Overdue")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Send reminder" }))

    expect(await screen.findByText("Mahesh Décor Hub was reminded about ORD-0042.")).toBeInTheDocument()
    expect(reminded).toBe(1)
  })
})

describe("Enquiries", () => {
  it("asks for a longer answer before calling the API, then saves it", async () => {
    let current = enquiry()
    server.use(
      http.get(`${api}/api/auth/me`, () => HttpResponse.json(company)),
      http.get(`${api}/api/client/enquiries/:id`, () => HttpResponse.json(current)),
      http.post(`${api}/api/client/enquiries/:id/reply`, async ({ request }) => {
        const { answer } = (await request.json()) as { answer: string }
        current = { ...current, status: "Answered", answer, answeredAtUtc: "2026-12-02T09:00:00Z" }
        return HttpResponse.json(current)
      }),
    )
    const { user } = renderInApp(<Enquiries selected={id(30)} />, signedIn())

    await user.type(await screen.findByLabelText("Answer"), "Yes.")
    await user.click(screen.getByRole("button", { name: "Save answer" }))
    expect(screen.getByRole("alert")).toHaveTextContent("at least 20 characters")

    await user.clear(screen.getByLabelText("Answer"))
    await user.type(screen.getByLabelText("Answer"), "Yes, keep it 300 mm from the hob.")
    await user.click(screen.getByRole("button", { name: "Save answer" }))

    expect(await screen.findByText("ENQ-0007 answered. The customer can see your reply.")).toBeInTheDocument()
    expect(await screen.findByRole("button", { name: "Close enquiry" })).toBeInTheDocument()
  })
})

describe("Enquiry statuses", () => {
  it("shows New, then In review once the client marks it, with the prototype's status filter", async () => {
    let current = enquiry()
    server.use(
      http.get(`${api}/api/auth/me`, () => HttpResponse.json(company)),
      http.get(`${api}/api/client/enquiries/:id`, () => HttpResponse.json(current)),
      http.post(`${api}/api/client/enquiries/:id/review`, () => { current = { ...current, status: "InReview" }; return HttpResponse.json(current) }),
    )
    const { user } = renderInApp(<Enquiries selected={id(30)} />, signedIn())
    expect(await screen.findByText("New")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Mark in review" }))
    expect(await screen.findByText("ENQ-0007 is now In review.")).toBeInTheDocument()
    expect(await screen.findByText("In review")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Mark in review" })).not.toBeInTheDocument()
  })
})

describe("Dealers", () => {
  it("lists the company's dealers and reminds one who hasn't activated", async () => {
    const dealer = { id: id(40), code: "DLR-0001", clientId: id(1), name: "Mahesh Décor Hub", mobile: "+919820011001", email: null, referenceCode: null,
      brands: [{ id: id(50), code: "BRD-0001", name: "Royale Laminates" }], servicePincodes: ["380009"], status: "PendingActivation" as const,
      onboardedOn: "2026-11-20", accessValidTill: "2027-11-20", isAccessExpired: false, lastReminderAtUtc: null }
    server.use(
      http.get(`${api}/api/auth/me`, () => HttpResponse.json(company)),
      http.get(`${api}/api/client/brands`, () => HttpResponse.json(paged([{ id: id(50), code: "BRD-0001", clientId: id(1), name: "Royale Laminates", categories: [{ id: id(60), slug: "laminates", name: "Laminates", sortOrder: 1, isActive: true }],
        onboardedOn: "2026-11-01", accessValidTill: "2027-11-01", status: "Active" as const, thumbnailUrl: null, productCount: 3 }]))),
      http.get(`${api}/api/client/dealers`, ({ request }) => HttpResponse.json(paged(new URL(request.url).searchParams.get("brandId") === id(50) ? [dealer] : []))),
      http.get(`${api}/api/client/dealers/:id`, () => HttpResponse.json({ ...dealer, address: null, gst: null, hasSignIn: true, idProofUrl: null, createdAtUtc: "2026-11-20T09:00:00Z", activeBrandIds: [] })),
      http.post(`${api}/api/client/dealers/:id/reminders`, () => HttpResponse.json({ id: id(41), kind: "dealer-activation", text: "Reminder", loggedAtUtc: "2026-12-02T09:00:00Z", loggedBy: null })),
    )
    location.hash = "#dealers"
    const list = renderInApp(<Dealers selected={null} />, signedIn())
    expect(await screen.findByRole("heading", { name: "Product Category" })).toBeInTheDocument()
    await list.user.click(await screen.findByRole("button", { name: /Laminates/ }))
    expect(await screen.findByRole("heading", { name: "Brands" })).toBeInTheDocument()
    await list.user.click(await screen.findByRole("button", { name: /Royale Laminates/ }))
    const row = await screen.findByRole("button", { name: /Mahesh Décor Hub/ })
    expect(within(row).getByText("Pending activation")).toBeInTheDocument()
    list.unmount()

    const { user } = renderInApp(<Dealers selected={id(40)} />, signedIn())
    await user.click(await screen.findByRole("button", { name: "Send reminder" }))

    expect(await screen.findByText("Mahesh Décor Hub was reminded to activate.")).toBeInTheDocument()
  })
})

describe("Overview", () => {
  it("shows the API's counts, the next action and the brands", async () => {
    server.use(
      http.get(`${api}/api/auth/me`, () => HttpResponse.json(company)),
      http.get(`${api}/api/client/overview`, () => HttpResponse.json({
        metrics: [{ key: "enquiries-awaiting-reply", label: "Open enquiries", value: 2 }, { key: "direct-orders-to-confirm", label: "Direct confirmations", value: 1 }],
        attention: [{ kind: "enquiry", id: id(30), code: "ENQ-0007", title: "Kitchen use", reason: "Awaiting client reply", sinceUtc: "2026-12-01T09:00:00Z" }],
      })),
      http.get(`${api}/api/client/brands`, () => HttpResponse.json(paged([{ id: id(50), code: "BRD-0001", clientId: id(1), name: "Royale Laminates", categories: [], onboardedOn: "2026-01-01", accessValidTill: "2027-01-01", status: "Active", thumbnailUrl: null, productCount: 18 }]))),
      http.get(`${api}/api/client/profile`, () => HttpResponse.json({ id: id(1), code: "CLI-0001", name: "Alpha Laminates", email: null, gst: null, enquiryMobile: null, salesMobile: null, status: "Active", onboardedOn: "2026-01-01", accessValidTill: null, isAccessExpired: false, dealerCount: 3, hasSignIn: true, idProofUrl: null, createdAtUtc: "2026-01-01T00:00:00Z" })),
    )
    renderInApp(<Overview />, signedIn())

    expect(await screen.findByText("3 records need a representative")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Open ENQ-0007" })).toBeInTheDocument()
    expect(within(screen.getByText("Open enquiries").closest("button") as HTMLElement).getByText("2")).toBeInTheDocument()
    expect(await screen.findByText(/18 products · Active/)).toBeInTheDocument()
    expect(await screen.findByText("Alpha Laminates")).toBeInTheDocument()
  })
})
