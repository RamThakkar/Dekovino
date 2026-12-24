import { afterEach, describe, expect, it, fireEvent, http, HttpResponse, screen, setupMockServer, waitFor, within } from "@dekovino/testing"
import { fixtures, renderInApp, testApiBaseUrl as api } from "@dekovino/app-shell/testing"
import { DashboardAccessConsole } from "./DashboardAccessConsole"
import { DesignRequestConsole } from "./DesignRequestConsole"
import { DesignerConsole } from "./DesignerConsole"
import { EnquiryConsole } from "./EnquiryConsole"
import { OrderConsole } from "./OrderConsole"
import { PincodeConsole } from "./PincodeConsole"
import { UserConsole } from "./UserConsole"

const Icon = () => null
const areas = ["Orders", "Enquiries", "Designs", "Users", "Designers", "DashboardAccess", "Pincodes", "Clients"]
const admin = fixtures.user({ permissions: areas.flatMap(area => ["View", "Add", "Edit"].map(action => `SuperAdmin.${area}.${action}`)) })
const signedIn = { accessToken: fixtures.tokens().accessToken }
const id = (n: number) => `1a2b3c4d-5e6f-0718-293a-4b5c6d7e8f${String(n).padStart(2, "0")}`
const clientId = id(1)
const paged = <T,>(items: T[]) => ({ items, totalCount: items.length, pageNumber: 1, pageSize: 100, totalPages: 1 })
const server = setupMockServer()
afterEach(() => { history.replaceState(null, "", "/") })

const order = {
  id: id(10), code: "ORD-0001", route: "Direct", client: { id: clientId, code: "CLI-0001", name: "Alpha Laminates" }, dealer: null, customerName: "Neha Joshi",
  productName: "Woodgrain Oak", designCode: "ALP-001", brandName: "Alpha Gloss", quantity: 4, total: null, currency: "INR", isQuotePending: true, status: "Confirmed",
  awaiting: "Client", isOverdue: true, isPaid: false, placedAtUtc: "2026-11-01T09:00:00Z", statusChangedAtUtc: "2026-11-02T09:00:00Z",
  confirmedQuantity: 4, deliveryDays: 7, lastReminderAtUtc: null,
}
const orderDetail = { summary: order, productId: id(11), customerMobile: null, deliveryAddress: "12 MG Road", deliveryPincode: "380009",
  history: [{ from: "Placed", to: "Confirmed", atUtc: "2026-11-02T09:00:00Z", by: "Alpha Laminates", note: null }], challanUrl: null, challanUploadedAtUtc: null, finish: null }
const enquiry = {
  id: id(20), code: "ENQ-0001", client: { id: clientId, code: "CLI-0001", name: "Alpha Laminates" }, subject: "Fire rating", question: "Is it fire rated?",
  customerName: "Neha Joshi", customerMobile: null, productId: null, productName: null, status: "AwaitingClient", answer: null, raisedAtUtc: "2026-11-01T09:00:00Z", answeredAtUtc: null,
}
const design = {
  id: id(30), code: "REQ-0001", title: "Kitchen wall", brief: null, customerName: "Neha Joshi", customerMobile: null, packageId: null, designer: null, status: "New",
  referenceImageUrl: null, raisedAtUtc: "2026-11-01T09:00:00Z", statusChangedAtUtc: "2026-11-01T09:00:00Z", resultImageUrl: null, isReadyToReturn: false,
  startedAtUtc: null, deliveredAtUtc: null, hasReferenceImage: false, hasResultImage: false, hotspots: [], looks: [],
}
const meera = { id: id(40), name: "Meera Iyer", employeeId: "EMP-7", whatsApp: null, email: "meera@sample.dekovino.local", workAreas: [{ key: "designs", label: "Custom designs" }], status: "Active", createdAtUtc: "2026-01-01T00:00:00Z" }
const alphaUser = { id: id(50), name: "Alpha Admin", role: "Client", roleKind: "Client", referenceId: "CLI-0001", email: "alpha@sample.dekovino.local", whatsApp: null, isActive: true, clientId, modules: [], createdAtUtc: "2026-01-01T00:00:00Z" }

function backend() {
  const calls: string[] = []
  const log = async (request: Request) => {
    const body = request.method === "DELETE" ? "" : ` ${await request.text()}`
    calls.push(`${request.method} ${new URL(request.url).pathname}${new URL(request.url).search}${body}`.trimEnd())
  }
  const problem = (status: number, detail: string) => HttpResponse.json({ status, title: "Bad Request", detail }, { status })
  server.use(
    http.get(`${api}/api/auth/me`, () => HttpResponse.json(admin)),
    http.get(`${api}/api/partners/clients`, () => HttpResponse.json(paged([{ id: clientId, code: "CLI-0001", name: "Alpha Laminates", email: null, status: "Active", onboardedOn: "2026-01-10", accessValidTill: null, isAccessExpired: false, dealerCount: 0 }]))),
    http.get(`${api}/api/ordering/orders`, () => HttpResponse.json(paged([order]))),
    http.get(`${api}/api/ordering/orders/:id`, () => HttpResponse.json(orderDetail)),
    http.post(`${api}/api/ordering/orders/:id/status`, async ({ request }) => {
      const body = await request.clone().json() as { status: string }
      await log(request)
      return body.status === "PaymentDone" ? problem(400, "Set the quoted total before recording payment.") : HttpResponse.json({ ...orderDetail, summary: { ...order, status: body.status } })
    }),
    http.put(`${api}/api/ordering/orders/:id/quote`, async ({ request }) => { await log(request); return HttpResponse.json({ ...orderDetail, summary: { ...order, total: 9600, isQuotePending: false } }) }),
    http.get(`${api}/api/engagement/enquiries`, () => HttpResponse.json(paged([enquiry]))),
    http.get(`${api}/api/engagement/enquiries/:id`, () => HttpResponse.json(enquiry)),
    http.post(`${api}/api/engagement/enquiries/:id/reply`, async ({ request }) => { await log(request); return HttpResponse.json({ ...enquiry, status: "Answered", answer: "Yes, class B1." }) }),
    http.get(`${api}/api/engagement/design-requests`, () => HttpResponse.json(paged([design]))),
    http.get(`${api}/api/engagement/design-requests/:id`, () => HttpResponse.json(design)),
    http.put(`${api}/api/engagement/design-requests/:id/designer`, async ({ request }) => { await log(request); return HttpResponse.json({ ...design, status: "Assigned", designer: { id: meera.id, name: meera.name } }) }),
    http.get(`${api}/api/access/designers`, () => HttpResponse.json(paged([meera]))),
    http.get(`${api}/api/access/designers/work-areas`, () => HttpResponse.json([{ key: "designs", label: "Custom designs" }, { key: "products", label: "Products" }])),
    http.post(`${api}/api/access/designers`, async ({ request }) => { await log(request); return HttpResponse.json({ ...meera, id: id(41), name: "Ravi Shah" }, { status: 201 }) }),
    http.post(`${api}/api/access/user-management/:id/deactivate`, async ({ request }) => { await log(request); return HttpResponse.json({ ...alphaUser, isActive: false }) }),
    http.post(`${api}/api/access/designers/:id/revoke`, async ({ request }) => { await log(request); return new HttpResponse(null, { status: 204 }) }),
    http.get(`${api}/api/access/user-management/options`, () => HttpResponse.json({ roles: [{ name: "Operations", kind: "Employee" }], modules: [{ key: "overview", label: "Overview", canAdd: false, canEdit: false }, { key: "orders", label: "Orders", canAdd: true, canEdit: true }] })),
    http.get(`${api}/api/access/user-management`, () => HttpResponse.json(paged([alphaUser]))),
    http.put(`${api}/api/access/user-management/:id`, async ({ request }) => { await log(request); return HttpResponse.json(alphaUser) }),
    http.post(`${api}/api/access/user-management`, async ({ request }) => { await log(request); return HttpResponse.json({ ...alphaUser, id: id(51), name: "Asha Rao" }, { status: 201 }) }),
    http.get(`${api}/api/access/dashboard-access/dashboards`, () => HttpResponse.json([{ key: "sales", label: "Sales overview" }])),
    http.get(`${api}/api/access/dashboard-access`, () => HttpResponse.json(paged([]))),
    http.post(`${api}/api/access/dashboard-access`, async ({ request }) => {
      await log(request)
      return HttpResponse.json({ id: id(60), code: "DSH-0001", dashboard: { key: "sales", label: "Sales overview" }, user: { id: alphaUser.id, name: alphaUser.name, email: alphaUser.email },
        client: { id: clientId, code: "CLI-0001", name: "Alpha Laminates" }, validTill: "2099-12-31", status: "Active", updatedAtUtc: "2026-11-01T09:00:00Z" }, { status: 201 })
    }),
    http.get(`${api}/api/serviceability/pincodes`, () => HttpResponse.json(paged([{ id: id(70), code: "380009", region: "Ahmedabad", isServiceable: true, createdAtUtc: "2026-01-01T00:00:00Z" }]))),
    http.post(`${api}/api/serviceability/pincodes`, async ({ request }) => {
      const { code } = await request.clone().json() as { code: string }
      await log(request)
      return code === "380009" ? problem(409, "Pincode 380009 is already registered.")
        : HttpResponse.json({ id: id(71), code: "380015", region: "Ahmedabad", isServiceable: true, createdAtUtc: "2026-01-01T00:00:00Z" }, { status: 201 })
    }),
    http.put(`${api}/api/serviceability/pincodes/:code/serviceable`, async ({ request }) => { await log(request); return new HttpResponse(null, { status: 204 }) }),
  )
  return calls
}
const writes = (calls: string[]) => calls.filter(call => !call.startsWith("GET"))

describe("Order console", () => {
  it("lists orders, refuses payment before a quote with the API's reason, then saves the quote and moves the order", async () => {
    const calls = backend()
    const { user } = renderInApp(<OrderConsole Icon={Icon} />, signedIn)

    const list = await screen.findByRole("region", { name: "Orders" })
    expect(await within(list).findByText("1 order · Select a row to view details")).toBeInTheDocument()
    expect(within(list).getByText(/Quote pending/)).toBeInTheDocument()
    expect(screen.getByText("Select a row")).toBeInTheDocument()
    await user.click(within(list).getByRole("button", { name: /ORD-0001/ }))
    const detail = await screen.findByRole("region", { name: "Order ORD-0001" })
    expect(await within(detail).findByText(/Placed → Payment pending/)).toBeInTheDocument()
    expect(within(list).getByRole("button", { name: /ORD-0001/ })).toHaveAttribute("aria-current", "true")

    await user.selectOptions(screen.getByLabelText("Current Order Status"), "Payment Done")
    await user.click(screen.getByRole("button", { name: "Update status" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Set the quoted total before recording payment.")

    await user.type(screen.getByLabelText("Quoted total (₹)"), "9600")
    await user.click(screen.getByRole("button", { name: "Save quote" }))
    expect(await screen.findByText("The quote for ORD-0001 is saved.")).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText("Current Order Status"), "Out for Delivery")
    await user.type(screen.getByLabelText("Note (optional)"), "Truck booked")
    await user.click(screen.getByRole("button", { name: "Update status" }))
    expect(await screen.findByText("ORD-0001 is now out for delivery.")).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Close detail" }))
    expect(await screen.findByText("Select a row")).toBeInTheDocument()

    expect(writes(calls)).toEqual([
      `POST /api/ordering/orders/${order.id}/status {"status":"PaymentDone","note":null}`,
      `PUT /api/ordering/orders/${order.id}/quote {"total":9600}`,
      `POST /api/ordering/orders/${order.id}/status {"status":"OutForDelivery","note":"Truck booked"}`,
    ])
  })
})

describe("Enquiries and custom designs", () => {
  it("filters the order list to overdue orders", async () => {
    backend()
    const seen: string[] = []
    server.use(http.get(`${api}/api/ordering/orders`, ({ request }) => { seen.push(new URL(request.url).search); return HttpResponse.json(paged([order])) }))
    const { user } = renderInApp(<OrderConsole Icon={Icon} />, signedIn)

    await screen.findByRole("region", { name: "Orders" })
    await user.selectOptions(screen.getByLabelText("Status"), "Overdue (running late)")
    await waitFor(() => expect(seen.some(search => search.includes("overdue=true") && !search.includes("status="))).toBe(true))
  })

  it("filters the order list to orders awaiting the dealer or the client", async () => {
    backend()
    const seen: string[] = []
    server.use(http.get(`${api}/api/ordering/orders`, ({ request }) => { seen.push(new URL(request.url).search); return HttpResponse.json(paged([order])) }))
    const { user } = renderInApp(<OrderConsole Icon={Icon} />, signedIn)

    await screen.findByRole("region", { name: "Orders" })
    await user.selectOptions(screen.getByLabelText("Status"), "Awaiting Dealer")
    await waitFor(() => expect(seen.some(search => search.includes("awaiting=Dealer") && !search.includes("status="))).toBe(true))
    await user.selectOptions(screen.getByLabelText("Status"), "Awaiting Client")
    await waitFor(() => expect(seen.some(search => search.includes("awaiting=Client"))).toBe(true))
  })

  it("shows an enquiry read-only: the client answers it, not the platform", async () => {
    const calls = backend()
    history.replaceState(null, "", `#enquiries?record=${enquiry.id}`)
    renderInApp(<EnquiryConsole Icon={Icon} />, signedIn)

    expect(within(await screen.findByLabelText("Enquiry details")).getByText("Is it fire rated?")).toBeInTheDocument()
    expect(screen.getByText("The client replies to this enquiry and updates its status.")).toBeInTheDocument()
    expect(screen.queryByLabelText("Answer for the customer")).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Save answer" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Close enquiry" })).not.toBeInTheDocument()
    expect(writes(calls)).toEqual([])
  })

  it("assigns a designer to a new design request", async () => {
    const calls = backend()
    history.replaceState(null, "", `#designs?record=${design.id}`)
    const { user } = renderInApp(<DesignRequestConsole Icon={Icon} />, signedIn)

    await user.selectOptions(await screen.findByLabelText("Assign to"), "Meera Iyer (EMP-7)")
    await user.click(screen.getByRole("button", { name: "Save designer" }))
    expect(await screen.findByText("REQ-0001 is assigned to Meera Iyer.")).toBeInTheDocument()
    expect(writes(calls)).toEqual([`PUT /api/engagement/design-requests/${design.id}/designer {"designerId":"${meera.id}"}`])
  })
})

describe("People", () => {
  it("adds a user without modules, then assigns module access in Manage Access; Add switches View on", async () => {
    const calls = backend()
    history.replaceState(null, "", "#users?section=add")
    const { user } = renderInApp(<UserConsole Icon={Icon} />, signedIn)

    await user.type(await screen.findByLabelText(/^Name/), "Asha Rao")
    await user.selectOptions(screen.getByLabelText(/^User Role/), "Operations")
    await user.type(screen.getByLabelText(/^Employee ID/), "EMP-12")
    await user.type(screen.getByLabelText(/^Email ID/), "asha@sample.dekovino.local")
    await user.type(screen.getByLabelText(/^Mobile Number/), "+919800000099")
    await user.type(screen.getByLabelText(/^Password/), "Sample-Pass-2026!")
    expect(screen.getByText(/New users start without module access/)).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Create User" }))
    expect(await screen.findByText("User Asha Rao created.")).toBeInTheDocument()
    expect(writes(calls)).toEqual([`POST /api/access/user-management ${JSON.stringify({
      name: "Asha Rao", role: "Operations", referenceId: "EMP-12", email: "asha@sample.dekovino.local", whatsApp: "+919800000099", modules: [], password: "Sample-Pass-2026!",
    })}`])
  })

  it("manages a user's module access: add a module, tick Add (View follows), save", async () => {
    const calls = backend()
    history.replaceState(null, "", `#users?section=access&record=${alphaUser.id}`)
    const { user } = renderInApp(<UserConsole Icon={Icon} />, signedIn)

    await user.click(await screen.findByRole("button", { name: /Manage module access/ }))
    expect(await screen.findByText("Manage access for Alpha Admin")).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText("Add module"), "Orders")
    await user.click(screen.getByLabelText("Orders: add"))
    expect(screen.getByLabelText("Orders: view")).toBeChecked()
    await user.click(screen.getByRole("button", { name: "Save changes" }))
    expect(await screen.findByText("Module access for Alpha Admin is saved.")).toBeInTheDocument()
    expect(writes(calls)).toEqual([`PUT /api/access/user-management/${alphaUser.id} ${JSON.stringify({
      name: "Alpha Admin", role: "Client", referenceId: "CLI-0001", email: "alpha@sample.dekovino.local", whatsApp: "",
      modules: [{ key: "orders", view: true, add: true, edit: false }],
    })}`])
  })

  it("deactivates a user after a confirmation, and offers Delete only for an inactive user", async () => {
    const calls = backend()
    history.replaceState(null, "", `#users?record=${alphaUser.id}`)
    const { user } = renderInApp(<UserConsole Icon={Icon} />, signedIn)

    await user.click(await screen.findByRole("button", { name: "Deactivate user" }))
    expect(screen.queryByRole("button", { name: "Delete user" })).not.toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Confirm deactivation" }))
    expect(await screen.findByText("Alpha Admin is deactivated.")).toBeInTheDocument()
    expect(writes(calls)).toEqual([`POST /api/access/user-management/${alphaUser.id}/deactivate`])
  })

  it("adds a designer with work areas and revokes one", async () => {
    const calls = backend()
    const { user } = renderInApp(<DesignerConsole Icon={Icon} />, signedIn)

    await user.click(await screen.findByRole("button", { name: "Add designer" }))
    await user.type(screen.getByLabelText("Name"), "Ravi Shah")
    await user.type(screen.getByLabelText("Employee ID"), "EMP-8")
    await user.click(await screen.findByRole("checkbox", { name: /Products/ }))
    await user.click(screen.getByRole("button", { name: "Save designer" }))
    expect(await screen.findByText("Designer Ravi Shah created.")).toBeInTheDocument()

    history.replaceState(null, "", `#designers?record=${meera.id}`)
    window.dispatchEvent(new HashChangeEvent("hashchange"))
    await user.click(await screen.findByRole("button", { name: "Revoke access" }))
    expect(await screen.findByText("Meera Iyer's access is revoked.")).toBeInTheDocument()
    expect(writes(calls)).toEqual([
      `POST /api/access/designers ${JSON.stringify({ name: "Ravi Shah", employeeId: "EMP-8", whatsApp: null, email: null, workAreas: ["products"], password: null })}`,
      `POST /api/access/designers/${meera.id}/revoke`,
    ])
  })

  it("clears a form error when the user goes back to the list", async () => {
    backend()
    const { user } = renderInApp(<DesignerConsole Icon={Icon} />, signedIn)

    await user.click(await screen.findByRole("button", { name: "Add designer" }))
    await user.click(screen.getByRole("button", { name: "Save designer" }))
    expect(await screen.findByText("Name is required.")).toBeInTheDocument()
    expect(screen.getByText("Employee ID is required.")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Back to designers" }))
    expect(screen.queryByText("Name is required.")).not.toBeInTheDocument()
  })

  it("grants a client user a dashboard until a date", async () => {
    const calls = backend()
    const { user } = renderInApp(<DashboardAccessConsole Icon={Icon} />, signedIn)

    await user.click(await screen.findByRole("button", { name: "Add dashboard grant" }))
    await user.selectOptions(screen.getByLabelText("Client"), "Alpha Laminates")
    await waitFor(() => expect(screen.getByLabelText("User")).toBeEnabled())
    await user.selectOptions(screen.getByLabelText("User"), "Alpha Admin (alpha@sample.dekovino.local)")
    await user.selectOptions(screen.getByLabelText("Dashboard"), "Sales overview")
    fireEvent.change(screen.getByLabelText("Access end date"), { target: { value: "2099-12-31" } })
    await user.click(screen.getByRole("button", { name: "Save access" }))
    expect(await screen.findByText(/Dashboard access for Alpha Admin created: Sales overview until/)).toBeInTheDocument()
    expect(writes(calls)).toEqual([`POST /api/access/dashboard-access ${JSON.stringify({ dashboard: "sales", validTill: "2099-12-31", userId: alphaUser.id })}`])
  })
})

describe("Pincodes", () => {
  it("shows the API's conflict for a known pincode, registers a new one and switches one off", async () => {
    const calls = backend()
    const { user } = renderInApp(<PincodeConsole Icon={Icon} />, signedIn)

    await user.click(await screen.findByRole("button", { name: "Add pincode" }))
    await user.type(screen.getByLabelText("Pincode"), "380009")
    await user.type(screen.getByLabelText("Region"), "Ahmedabad")
    await user.click(screen.getByRole("button", { name: "Save pincode" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Pincode 380009 is already registered.")
    await user.clear(screen.getByLabelText("Pincode"))
    await user.type(screen.getByLabelText("Pincode"), "380015")
    await user.click(screen.getByRole("button", { name: "Save pincode" }))
    expect(await screen.findByText("Pincode 380015 created.")).toBeInTheDocument()

    await user.click(await screen.findByRole("button", { name: "Switch off" }))
    expect(await screen.findByText("Pincode 380009 is switched off.")).toBeInTheDocument()
    expect(writes(calls).at(-1)).toBe("PUT /api/serviceability/pincodes/380009/serviceable?isServiceable=false")
  })
})
