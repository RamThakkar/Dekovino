import { describe, expect, it, vi, http, HttpResponse, screen, setupMockServer, within } from "@dekovino/testing"
import { renderInApp, testApiBaseUrl as api } from "@dekovino/app-shell/testing"
import { OverviewContent } from "./overview"

const overview = {
  metrics: [
    { key: "orders-awaiting", label: "Orders awaiting action", value: 7 },
    { key: "open-enquiries", label: "Open enquiries", value: 12 },
    { key: "something-new", label: "A metric this screen doesn't know", value: 3 },
  ],
  attention: [
    { kind: "order", id: "1a2b3c4d-5e6f-0718-293a-4b5c6d7e8f91", code: "ORD-0042", title: "Oak Veneer 1mm", reason: "Overdue in Placed", sinceUtc: "2026-12-01T09:30:00Z" },
  ],
}

const server = setupMockServer()

describe("Overview", () => {
  it("shows the live counts and what needs attention from the API", async () => {
    server.use(http.get(`${api}/api/overview`, () => HttpResponse.json(overview)))
    const go = vi.fn()
    const { user } = renderInApp(<OverviewContent go={go} />)

    const card = (await screen.findByText("Orders awaiting action")).closest("[data-metric]") as HTMLElement
    expect(within(card).getByText("07")).toBeInTheDocument()
    expect(screen.getByText("12")).toBeInTheDocument()
    expect(screen.getByText("Oak Veneer 1mm")).toBeInTheDocument()
    expect(screen.getByText(/ORD-0042 · Overdue in Placed/)).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "View details: Orders awaiting action" }))
    expect(go).toHaveBeenCalledWith("orders")
    // A metric added on the server shows up even before this screen links it anywhere.
    expect(screen.getByText("A metric this screen doesn't know")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "View details: A metric this screen doesn't know" })).not.toBeInTheDocument()
  })

  it("says when nothing needs attention", async () => {
    server.use(http.get(`${api}/api/overview`, () => HttpResponse.json({ metrics: [], attention: [] })))
    renderInApp(<OverviewContent go={vi.fn()} />)

    expect(await screen.findByText("Nothing needs attention right now.")).toBeInTheDocument()
  })

  it("explains a server failure with a reference and recovers on Try again", async () => {
    let fail = true
    server.use(http.get(`${api}/api/overview`, () => fail
      ? HttpResponse.json({ status: 500, title: "Internal Server Error", traceId: "trace-123" }, { status: 500 })
      : HttpResponse.json(overview)))
    const { user } = renderInApp(<OverviewContent go={vi.fn()} />)

    const alert = await screen.findByRole("alert")
    expect(alert).toHaveTextContent("Something went wrong on our side. Please try again.")
    expect(alert).toHaveTextContent("Reference: trace-123")

    fail = false
    await user.click(within(alert).getByRole("button", { name: "Try again" }))
    expect(await screen.findByText("Orders awaiting action")).toBeInTheDocument()
  })
})
