import { describe, expect, it, fireEvent, http, HttpResponse, screen, setupMockServer, vi, waitFor, within } from "@dekovino/testing"
import { fixtures, renderInApp, testApiBaseUrl as api } from "@dekovino/app-shell/testing"
import type { DesignRequest } from "@dekovino/api-client"
import { DesignBoard } from "./design-board"
import { WorkDesk } from "./work-desk"

const designer = fixtures.user({ email: "meera.design@sample.dekovino.local", fullName: "Meera Iyer", roles: ["Designer"], permissions: ["Designer.Workspace.View", "Designer.Designs.Edit"] })

function request(overrides: Partial<DesignRequest> = {}): DesignRequest {
  return {
    id: "1a2b3c4d-5e6f-0718-293a-4b5c6d7e8f10", code: "DSR-0007", title: "Living room feature wall", brief: "Warm oak slats.",
    customerName: "Neha Joshi", customerMobile: "+919900000001", packageId: null,
    designer: { id: designer.id, name: "Meera Iyer" }, status: "Assigned", referenceImageUrl: null,
    raisedAtUtc: "2026-12-01T09:00:00Z", statusChangedAtUtc: "2026-12-01T09:00:00Z", resultImageUrl: null,
    isReadyToReturn: false, startedAtUtc: null, deliveredAtUtc: null, hasReferenceImage: false, hasResultImage: false, hotspots: [], looks: [],
    ...overrides,
  }
}

const paged = (items: DesignRequest[]) => ({ items, totalCount: items.length, pageNumber: 1, pageSize: 100, totalPages: 1 })
const server = setupMockServer()

/** A small backend for one request that moves through the real states. */
function backend(initial: DesignRequest, user = designer) {
  let current = initial
  const calls: string[] = []
  const save = (next: Partial<DesignRequest>) => { current = { ...current, ...next }; return HttpResponse.json(current) }
  server.use(
    http.get(`${api}/api/auth/me`, () => HttpResponse.json(user)),
    http.get(`${api}/api/designer/design-requests`, () => HttpResponse.json(paged([current]))),
    http.post(`${api}/api/designer/design-requests/:id/start`, () => { calls.push("start"); return save({ status: "InProgress", startedAtUtc: "2026-12-02T09:00:00Z" }) }),
    http.post(`${api}/api/files/uploads`, async ({ request: r }) => {
      calls.push(`ticket ${JSON.stringify(await r.json())}`)
      return HttpResponse.json({ uploadKey: "tmp/key-1", url: `${api}/api/files/local/token-1`, method: "PUT", headers: { "Content-Type": "image/png" }, expiresAtUtc: "2026-12-02T10:00:00Z", maxBytes: 12582912 })
    }),
    http.put(`${api}/api/files/local/token-1`, () => { calls.push("file sent"); return new HttpResponse(null, { status: 204 }) }),
    http.put(`${api}/api/designer/design-requests/:id/result`, async ({ request: r }) => {
      calls.push(`attach ${JSON.stringify(await r.json())}`)
      return save({ isReadyToReturn: true, hasResultImage: true, resultImageUrl: `${api}/api/files/local/result` })
    }),
    http.put(`${api}/api/designer/design-requests/:id/hotspots`, async ({ request: r }) => {
      const body = await r.json() as { hotspots: DesignRequest["hotspots"] }
      calls.push(`hotspots ${JSON.stringify(body.hotspots.map(h => ({ name: h.name, corners: h.points.length, suggested: h.suggestedProductIds, pick: h.pickProductId })))}`)
      return save({ hotspots: body.hotspots, isReadyToReturn: body.hotspots.length > 0 })
    }),
    http.get(`${api}/api/store/products`, () => HttpResponse.json(paged([oak] as never[]))),
    http.get(`${api}/api/store/products/:id`, () => HttpResponse.json({ product: oak, description: null, catalogue: null, related: [] })),
    http.get(`${api}/api/designer/scenes/vocabulary`, () => HttpResponse.json({ roomTypes: ["Kitchen"], surfaceTypes: ["Upper cabinet"] })),
    http.post(`${api}/api/designer/design-requests/:id/publish`, async ({ request: r }) => {
      const body = await r.json() as { hotspots: DesignRequest["hotspots"] }
      calls.push(`publish ${JSON.stringify(body.hotspots.map(h => ({ name: h.name, type: h.surfaceType, pick: h.pickProductId })))}`)
      return save({ hotspots: body.hotspots, status: "Delivered", deliveredAtUtc: "2026-12-03T09:00:00Z", isReadyToReturn: false })
    }),
    http.post(`${api}/api/designer/design-requests/:id/return`, () => { calls.push("return"); return save({ status: "Delivered", deliveredAtUtc: "2026-12-03T09:00:00Z" }) }),
    http.post(`${api}/api/designer/design-requests/:id/nudge`, () => { calls.push("nudge"); return HttpResponse.json({ id: "1a2b3c4d-5e6f-0718-293a-4b5c6d7e8f20", kind: "customer-design-reminder", text: "Reminder", loggedAtUtc: "2026-12-02T09:00:00Z", loggedBy: "Meera Iyer" }) }),
  )
  return calls
}

const oak = {
  id: "1a2b3c4d-5e6f-0718-293a-4b5c6d7e8f55", name: "Woodgrain Oak", designCode: "ALP-001", group: "Woodgrain", category: { id: "1a2b3c4d-5e6f-0718-293a-4b5c6d7e8f56", name: "Laminates" },
  brand: { id: "1a2b3c4d-5e6f-0718-293a-4b5c6d7e8f57", name: "Alpha Gloss" }, catalogueId: null, dimensions: null, finishes: ["Matt"], discountType: null, discountValue: null,
  inStock: true, imageUrl: `${api}/api/files/public/oak.jpg`, thumbnailUrl: `${api}/api/files/public/oak-thumb.jpg`,
}

const png = () => new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], "final.png", { type: "image/png" })

describe("Request board", () => {
  it("takes a request from assigned to returned: start, attach the image, return", async () => {
    const calls = backend(request())
    const { user } = renderInApp(<DesignBoard />, { accessToken: fixtures.tokens().accessToken })

    const board = await screen.findByRole("region", { name: "Request DSR-0007" })
    expect(within(board).getByText("Assigned")).toBeInTheDocument()
    await user.click(await within(board).findByRole("button", { name: "Start design" }))
    expect(await screen.findByText("DSR-0007 is in progress.")).toBeInTheDocument()

    await user.upload(screen.getByLabelText("Final image"), png())
    expect(await screen.findByText(/final.png attached/)).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Open the attached image" })).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Return to customer" }))
    expect(await screen.findByText("DSR-0007 was returned to Neha Joshi.")).toBeInTheDocument()
    await waitFor(() => expect(within(screen.getByRole("region", { name: "Request DSR-0007" })).getAllByText("Completed").length).toBeGreaterThan(0))

    expect(calls).toEqual([
      "start",
      'ticket {"purpose":"design-result","fileName":"final.png","contentType":"image/png","sizeBytes":8}',
      "file sent",
      'attach {"uploadKey":"tmp/key-1"}',
      "return",
    ])
  })

  it("can't return before the final image is attached", async () => {
    backend(request({ status: "InProgress", startedAtUtc: "2026-12-02T09:00:00Z" }))
    renderInApp(<DesignBoard />, { accessToken: fixtures.tokens().accessToken })

    expect(await screen.findByRole("button", { name: "Return to customer" })).toBeDisabled()
  })

  it("refuses a file that isn't an image without calling the API", async () => {
    const calls = backend(request({ status: "InProgress" }))
    renderInApp(<DesignBoard />, { accessToken: fixtures.tokens().accessToken, appQueryClient: true })

    fireEvent.change(await screen.findByLabelText("Final image"), { target: { files: [new File(["%PDF"], "brief.pdf", { type: "application/pdf" })] } })

    expect(await screen.findByRole("alert")).toHaveTextContent("Choose a PNG, JPG or WebP image")
    expect(calls).toEqual([])
  })

  it("nudges the customer about an open request", async () => {
    const calls = backend(request({ status: "InProgress" }))
    const { user } = renderInApp(<DesignBoard />, { accessToken: fixtures.tokens().accessToken })

    await user.click(await screen.findByRole("button", { name: "Nudge end user" }))

    expect(await screen.findByText("Neha Joshi was reminded about DSR-0007.")).toBeInTheDocument()
    expect(calls).toEqual(["nudge"])
  })

  it("shows the API's refusal when the request was reassigned meanwhile", async () => {
    backend(request())
    server.use(http.post(`${api}/api/designer/design-requests/:id/start`, () =>
      HttpResponse.json({ status: 404, title: "Not Found", detail: "Design request was not found.", errorCode: "not_found" }, { status: 404 })))
    const { user } = renderInApp(<DesignBoard />, { accessToken: fixtures.tokens().accessToken, appQueryClient: true })

    await user.click(await screen.findByRole("button", { name: "Start design" }))

    expect(await screen.findByRole("alert")).toHaveTextContent("Design request was not found.")
  })

  it("is read-only without the Designs.Edit permission", async () => {
    backend(request(), fixtures.user({ permissions: ["Designer.Workspace.View"] }))
    renderInApp(<DesignBoard />, { accessToken: fixtures.tokens().accessToken })

    await waitFor(() => expect(screen.getByRole("button", { name: "Start design" })).toBeDisabled())
    expect(screen.getByRole("button", { name: "Nudge end user" })).toBeDisabled()
  })

  it("says so when nothing is assigned", async () => {
    server.use(
      http.get(`${api}/api/auth/me`, () => HttpResponse.json(designer)),
      http.get(`${api}/api/designer/design-requests`, () => HttpResponse.json(paged([]))),
    )
    renderInApp(<DesignBoard />, { accessToken: fixtures.tokens().accessToken })

    expect(await screen.findByText("No design requests")).toBeInTheDocument()
  })
})

describe("Work desk", () => {
  it("shows the API's counts, the queue and recent notifications", async () => {
    backend(request({ status: "InProgress", isReadyToReturn: true, hasResultImage: true }))
    server.use(
      http.get(`${api}/api/designer/overview`, () => HttpResponse.json({
        metrics: [
          { key: "my-open-design-requests", label: "Open requests", value: 1 },
          { key: "my-designs-ready-to-return", label: "Ready to return", value: 1 },
          { key: "orders-overdue", label: "Overdue orders", value: 4 },
        ],
        attention: [],
      })),
      http.get(`${api}/api/me/notifications`, () => HttpResponse.json({ items: [{
        id: "1a2b3c4d-5e6f-0718-293a-4b5c6d7e8f30", kind: "designer-assigned", kindLabel: "Design request assigned", recipient: "Designer",
        recipientName: "Meera Iyer", subject: "DSR-0007 Living room feature wall", relatedType: "design-request", relatedId: request().id,
        clientId: null, text: "Assigned to you.", delivery: "Logged", loggedBy: "Platform Admin", createdAtUtc: "2026-12-01T09:00:00Z", acknowledgedAtUtc: null,
      }], totalCount: 1, pageNumber: 1, pageSize: 3, totalPages: 1 })),
    )
    renderInApp(<WorkDesk go={() => undefined} />, { accessToken: fixtures.tokens().accessToken })

    const overdue = await screen.findByText("Overdue follow-ups")
    expect(within(overdue.closest("button") as HTMLElement).getByText("4")).toBeInTheDocument()
    // Orders aren't among this designer's work areas, so the count doesn't link anywhere.
    expect(overdue.closest("button")).toBeDisabled()
    expect(await screen.findByText("Review & return")).toBeInTheDocument()
    expect(await screen.findByText(/Design request assigned: DSR-0007 Living room feature wall/)).toBeInTheDocument()
  })
})

describe("Hotspot editor", () => {
  it("marks an area on the room photo with a type and a suggested design, saves a draft, then publishes to the customer", async () => {
    if (!("PointerEvent" in window)) vi.stubGlobal("PointerEvent", class extends MouseEvent { pointerId = 1 })
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ left: 0, top: 0, width: 200, height: 100, right: 200, bottom: 100, x: 0, y: 0, toJSON: () => ({}) })
    const calls = backend(request({ status: "InProgress", startedAtUtc: "2026-12-02T09:00:00Z", referenceImageUrl: `${api}/api/files/local/room`, hasReferenceImage: true }))
    const { user } = renderInApp(<DesignBoard />, { accessToken: fixtures.tokens().accessToken })

    await user.click(await screen.findByRole("button", { name: "Create Hotspot" }))
    const editor = await screen.findByRole("region", { name: "Room hotspots" })
    await user.click(within(editor).getByRole("button", { name: "Draw polygon" }))
    expect(within(editor).getByRole("status")).toHaveTextContent("Drawing · 0 points placed")
    const stage = within(editor).getByAltText("The customer's room photo for DSR-0007").parentElement!
    for (const [x, y] of [[20, 20], [100, 20], [100, 80]]) fireEvent.pointerUp(stage, { clientX: x, clientY: y })
    await user.click(within(editor).getByRole("button", { name: "Complete polygon" }))

    await user.clear(within(editor).getByLabelText("Name"))
    await user.type(within(editor).getByLabelText("Name"), "Feature wall")
    await user.type(within(editor).getByLabelText("Surface type (optional)"), "Wall panel")
    await user.type(within(editor).getByLabelText("Suggest a design"), "oak")
    await user.click(await within(editor).findByRole("button", { name: /Woodgrain Oak/ }))
    expect(await within(editor).findByRole("button", { name: "Designer's pick" })).toBeInTheDocument()

    await user.click(within(editor).getByRole("button", { name: "Save draft" }))
    await waitFor(() => expect(calls).toContain(`hotspots ${JSON.stringify([{ name: "Feature wall", corners: 3, suggested: [oak.id], pick: oak.id }])}`))
    expect(await screen.findByText("Draft saved: 1 area.")).toBeInTheDocument()

    await user.click(within(await screen.findByRole("region", { name: "Room hotspots" })).getByRole("button", { name: "Publish to customer" }))
    await waitFor(() => expect(calls).toContain(`publish ${JSON.stringify([{ name: "Feature wall", type: "Wall panel", pick: oak.id }])}`))
    expect(await screen.findByText("Published to Neha Joshi. They get a WhatsApp message and an email.")).toBeInTheDocument()
    expect(calls).not.toContain("return")
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })
})
