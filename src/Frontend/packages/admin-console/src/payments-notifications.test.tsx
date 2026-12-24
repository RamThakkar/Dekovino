import { vi } from "vitest"
import { afterEach, describe, expect, it, fireEvent, http, HttpResponse, screen, setupMockServer, waitFor, within } from "@dekovino/testing"
import { fixtures, renderInApp, testApiBaseUrl as api } from "@dekovino/app-shell/testing"
import { NotificationConsole } from "./NotificationConsole"
import { PaymentConsole } from "./PaymentConsole"

const Icon = () => null
const admin = fixtures.user({ permissions: ["SuperAdmin.Payments.View", "SuperAdmin.Notifications.View", "SuperAdmin.Notifications.Add"] })
const signedIn = { accessToken: fixtures.tokens().accessToken }
const id = (n: number) => `1a2b3c4d-5e6f-0718-293a-4b5c6d7e8f${String(n).padStart(2, "0")}`
const paged = <T,>(items: T[]) => ({ items, totalCount: items.length, pageNumber: 1, pageSize: 100, totalPages: 1 })
const server = setupMockServer()
afterEach(() => { history.replaceState(null, "", "/") })

// jsdom can't draw PDFs: the PDF.js part of the viewer is replaced; the popup itself is real.
vi.mock("../../portal-kit/src/pdf-document", async () => {
  const { PdfShell } = await import("../../portal-kit/src/pdf-shell")
  return { default: (props: Omit<Parameters<typeof PdfShell>[0], "children">) => <PdfShell {...props}><p>Pages of {props.file.title}</p></PdfShell> }
})

const invoice = {
  id: id(40), number: "DKV/26-27/000001", invoiceDate: "2026-11-01", kind: "Business", purpose: "order", relatedId: id(9), reference: "ORD-0007",
  paymentCode: "PAY-0001", buyerName: "Neha Joshi", buyerCompany: "Joshi Interiors LLP", buyerGstin: "27AAPFU0939F1ZV", placeOfSupply: "27",
  placeOfSupplyName: "Maharashtra", taxableValue: 4576.27, cgst: 0, sgst: 0, igst: 823.73, total: 5400, currency: "INR", issuedAtUtc: "2026-11-01T09:02:00Z",
}

const paid = {
  id: id(1), code: "PAY-0001", purpose: "order", relatedId: id(9), reference: "ORD-0007", amount: 5400, currency: "INR", status: "Paid",
  gateway: "Razorpay", method: "Upi", failureReason: null, createdAtUtc: "2026-11-01T09:00:00Z", paidAtUtc: "2026-11-01T09:02:00Z",
}
const failed = { ...paid, id: id(2), code: "PAY-0002", purpose: "package", reference: "PKG-0001", amount: 499, status: "Failed", method: null, failureReason: "The gateway reported a failed payment.", paidAtUtc: null }
const order = {
  id: id(9), code: "ORD-0007", route: "Direct", client: { id: id(3), code: "CLI-0001", name: "Alpha Laminates" }, dealer: null, customerName: "Neha Joshi",
  productName: "Woodgrain Oak", designCode: "ALP-001", brandName: null, quantity: 2, total: null, currency: "INR", isQuotePending: true, status: "Confirmed",
  awaiting: "Client", isOverdue: false, isPaid: false, placedAtUtc: "2026-11-01T09:00:00Z", statusChangedAtUtc: "2026-11-01T09:00:00Z",
  confirmedQuantity: null, deliveryDays: null, lastReminderAtUtc: null,
}
const notice = {
  id: id(20), kind: "dealer-follow-up", kindLabel: "Dealer follow-up", recipient: "Dealer", recipientName: "Shah Interiors", subject: "ORD-0007",
  relatedType: null, relatedId: null, clientId: null, text: "Dealer follow-up for ORD-0007.", delivery: "Queued", loggedBy: "Platform Admin",
  createdAtUtc: "2026-11-01T09:00:00Z", acknowledgedAtUtc: null,
}

function backend() {
  const calls: string[] = []
  server.use(
    http.get(`${api}/api/auth/me`, () => HttpResponse.json(admin)),
    http.get(`${api}/api/billing/payments`, ({ request }) => {
      const status = new URL(request.url).searchParams.get("status")
      calls.push(`payments ${new URL(request.url).search}`)
      return HttpResponse.json(paged(status === "Paid" ? [paid] : [paid, failed]))
    }),
    http.get(`${api}/api/billing/payments/summary`, () => HttpResponse.json({ paidCount: 1, collected: 5400, currency: "INR" })),
    http.get(`${api}/api/billing/queue`, ({ request }) => { calls.push(`queue ${new URL(request.url).search}`); return HttpResponse.json(paged([order])) }),
    http.get(`${api}/api/billing/packages`, () => HttpResponse.json(paged([]))),
    http.get(`${api}/api/billing/invoices`, ({ request }) => { calls.push(`invoices ${new URL(request.url).search}`); return HttpResponse.json(paged([invoice])) }),
    http.get(`${api}/api/billing/invoices/export`, ({ request }) => {
      calls.push(`export ${new URL(request.url).search}`)
      return new HttpResponse("Invoice number\r\n", { headers: { "Content-Type": "text/csv" } })
    }),
    http.get(`${api}/api/billing/invoices/:id/pdf`, ({ params }) => {
      calls.push(`pdf ${String(params.id)}`)
      return new HttpResponse("%PDF-1.4", { headers: { "Content-Type": "application/pdf" } })
    }),
    http.get(`${api}/api/notifications/kinds`, () => HttpResponse.json([{ key: "dealer-follow-up", label: "Dealer follow-up", recipient: "Dealer" }])),
    http.get(`${api}/api/notifications`, () => HttpResponse.json(paged([notice]))),
    http.get(`${api}/api/notifications/:id/deliveries`, () => HttpResponse.json([
      { id: id(30), channel: "WhatsApp", address: "+919800000010", state: "Sent", attempts: 1, nextAttemptAtUtc: "2026-11-01T09:00:00Z", provider: "Meta", providerMessageId: "wamid.1", lastError: null, createdAtUtc: "2026-11-01T09:00:00Z", completedAtUtc: "2026-11-01T09:00:05Z" },
      { id: id(31), channel: "Sms", address: "+919800000010", state: "Failed", attempts: 3, nextAttemptAtUtc: "2026-11-01T09:00:00Z", provider: "Msg91", providerMessageId: null, lastError: "MSG91: Invalid flow", createdAtUtc: "2026-11-01T09:00:00Z", completedAtUtc: null },
    ])),
    http.post(`${api}/api/notifications/requests`, async ({ request }) => { calls.push(`log ${await request.text()}`); return HttpResponse.json(notice, { status: 201 }) }),
  )
  return calls
}

describe("Payments & subscriptions", () => {
  it("lists tax invoices, filters by type and month, exports a month as CSV and opens one as a PDF", async () => {
    Object.assign(URL, { createObjectURL: () => "blob:invoice", revokeObjectURL: () => undefined })
    const calls = backend()
    const { user } = renderInApp(<PaymentConsole Icon={Icon} />, signedIn)

    await user.click(await screen.findByRole("tab", { name: "Invoices" }))
    const table = await screen.findByRole("region", { name: "Tax invoices" })
    const row = within(table).getByText("DKV/26-27/000001").closest("tr")!
    expect(within(row).getByText("Joshi Interiors LLP")).toBeInTheDocument()
    expect(within(row).getByText("Maharashtra")).toBeInTheDocument()
    expect(within(row).getByText("IGST", { exact: false })).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText("Type"), "Business")
    fireEvent.change(screen.getByLabelText("Month"), { target: { value: "2026-11" } })
    await waitFor(() => expect(calls).toContain("invoices ?pageSize=12&pageNumber=1&kind=Business&month=2026-11"))

    await user.click(screen.getByRole("button", { name: "Export 2026-11 CSV" }))
    await waitFor(() => expect(calls).toContain("export ?month=2026-11"))

    await user.click(within(row).getByRole("button", { name: /View details for DKV\/26-27\/000001/ }))
    const viewer = await screen.findByRole("dialog", { name: "Tax invoice DKV/26-27/000001" })
    expect(calls).toContain(`pdf ${id(40)}`)
    expect(await within(viewer).findByText("Pages of Tax invoice DKV/26-27/000001")).toBeInTheDocument()
  })

  it("lists payments per order like the prototype: invoice, status filter and a link to the order", async () => {
    const calls = backend()
    const { user } = renderInApp(<PaymentConsole Icon={Icon} />, signedIn)

    const table = await screen.findByRole("region", { name: "Payments" })
    expect(within(table).getByText("ORD-0007")).toBeInTheDocument()
    expect(within(table).getByText("Neha Joshi")).toBeInTheDocument()
    for (const heading of ["Order / Customer", "Amount", "Payment status", "Invoice", "Order"]) expect(within(table).getAllByRole("columnheader", { name: new RegExp(`^${heading}`) }).length).toBeGreaterThan(0)
    expect(within(table).getAllByText("Quote pending").length).toBeGreaterThan(0)
    expect(await within(table).findByRole("button", { name: /View invoice/ })).toBeInTheDocument()
    await waitFor(() => expect(calls.some(call => call.startsWith("invoices") && call.includes(`relatedIds=${id(9)}`))).toBe(true))
    expect(within(table).getByRole("button", { name: /^Open/ })).toBeInTheDocument()

    const options = within(screen.getByLabelText("Status")).getAllByRole("option").map(option => option.textContent)
    expect(options).toEqual(["All statuses", "Paid", "Awaiting payment", "Quote pending", "Due on delivery", "Failed", "Cancelled"])
    await user.selectOptions(screen.getByLabelText("Status"), "Awaiting payment")
    await waitFor(() => expect(calls).toContain("queue ?pageSize=12&pageNumber=1&filter=AwaitingPayment"))
  })

  it("keeps the gateway's online payments, with the total collected, as an extra tab", async () => {
    const calls = backend()
    const { user } = renderInApp(<PaymentConsole Icon={Icon} />, signedIn)

    const summary = await screen.findByLabelText("Payment summary")
    await waitFor(() => expect(within(summary).getByText("₹5,400")).toBeInTheDocument())
    await user.click(screen.getByRole("tab", { name: "Online payments" }))
    const table = await screen.findByRole("region", { name: "Payments" })
    expect(within(table).getByText("PAY-0002")).toBeInTheDocument()
    expect(within(table).getByText(/The gateway reported a failed payment/)).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText("Status"), "Failed")
    await waitFor(() => expect(calls).toContain("payments ?pageSize=12&pageNumber=1&status=Failed"))
  })

  it("shows the subscriptions as a tab", async () => {
    backend()
    const { user } = renderInApp(<PaymentConsole Icon={Icon} />, signedIn)

    await user.click(await screen.findByRole("tab", { name: "Subscriptions" }))
    expect(await screen.findByRole("heading", { name: "Subscriptions" })).toBeInTheDocument()
  })
})

describe("Notifications", () => {
  it("lists notices and shows how one was delivered on each channel", async () => {
    backend()
    const { user } = renderInApp(<NotificationConsole Icon={Icon} />, signedIn)

    await user.click(await screen.findByRole("button", { name: /Dealer follow-up/ }))
    const deliveries = await screen.findByRole("table", { name: "Deliveries" })
    expect(within(deliveries).getByText("WhatsApp")).toBeInTheDocument()
    expect(within(deliveries).getByText("MSG91: Invalid flow")).toBeInTheDocument()
  })

  it("logs a request, which notifies the recipient", async () => {
    const calls = backend()
    const { user } = renderInApp(<NotificationConsole Icon={Icon} />, signedIn)

    await user.click(await screen.findByRole("button", { name: "Log a request" }))
    await user.click(screen.getByRole("button", { name: "Log and notify" }))
    expect(await screen.findByText("Kind of request is required.")).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText("Kind of request"), "Dealer follow-up (to dealer)")
    await user.type(screen.getByLabelText("About"), "ORD-0007")
    await user.type(screen.getByLabelText("Note (optional)"), "Please confirm the delivery date.")
    await user.click(screen.getByRole("button", { name: "Log and notify" }))

    expect(await screen.findByText("Dealer follow-up logged for Shah Interiors.")).toBeInTheDocument()
    expect(calls.filter(call => call.startsWith("log"))).toEqual([`log ${JSON.stringify({
      kind: "dealer-follow-up", subject: "ORD-0007", recipientName: null, note: "Please confirm the delivery date.", relatedType: null, relatedId: null, clientId: null,
    })}`])
  })
})
