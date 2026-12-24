import { vi, afterEach, describe, expect, fireEvent, it, http, HttpResponse, screen, setupMockServer, within } from "@dekovino/testing"
import { fixtures, renderInApp, testApiBaseUrl as api } from "@dekovino/app-shell/testing"
import type { Brand } from "@dekovino/api-client"
import { BrandManagement } from "./brand-management"

const admin = fixtures.user({ permissions: ["SuperAdmin.Clients.View", "SuperAdmin.Brands.View", "SuperAdmin.Brands.Add", "SuperAdmin.Brands.Edit"] })
const clientId = "1a2b3c4d-5e6f-0718-293a-4b5c6d7e8f01"
const category = { id: "1a2b3c4d-5e6f-0718-293a-4b5c6d7e8f41", slug: "decorative", name: "Decorative Laminates", sortOrder: 1, isActive: true }
const gloss: Brand = {
  id: "1a2b3c4d-5e6f-0718-293a-4b5c6d7e8f31", code: "BRD-001", clientId, name: "Alpha Gloss", categories: [category],
  onboardedOn: "2026-01-10", accessValidTill: "2026-01-10", status: "PendingActivation", thumbnailUrl: null, productCount: 4,
}
const paged = <T,>(items: T[]) => ({ items, totalCount: items.length, pageNumber: 1, pageSize: 100, totalPages: 1 })
const server = setupMockServer()
afterEach(() => { history.replaceState(null, "", "/") })

function backend() {
  const calls: string[] = []
  const brands = [{ ...gloss }]
  server.use(
    http.get(`${api}/api/auth/me`, () => HttpResponse.json(admin)),
    http.get(`${api}/api/partners/clients`, () => HttpResponse.json(paged([{ id: clientId, code: "CLI-0001", name: "Alpha Laminates", email: null, status: "Active", onboardedOn: "2026-01-10", accessValidTill: null, isAccessExpired: false, dealerCount: 2 }]))),
    http.get(`${api}/api/partners/clients/:id`, () => HttpResponse.json({
      id: clientId, code: "CLI-0001", name: "Alpha Laminates", email: null, gst: null, enquiryMobile: null, salesMobile: null, status: "Active",
      onboardedOn: "2026-01-10", accessValidTill: null, isAccessExpired: false, dealerCount: 2, hasSignIn: true, idProofUrl: null, createdAtUtc: "2026-01-10T09:00:00Z",
    })),
    http.get(`${api}/api/catalogue/categories`, () => HttpResponse.json([category])),
    http.get(`${api}/api/catalogue/clients/:id/brands`, () => HttpResponse.json(paged(brands))),
    http.post(`${api}/api/files/uploads`, async ({ request }) => {
      calls.push(`ticket ${JSON.stringify(await request.json())}`)
      return HttpResponse.json({ uploadKey: "tmp/thumb-1", url: `${api}/api/files/local/token-1`, method: "PUT", headers: { "Content-Type": "image/png" }, expiresAtUtc: "2026-12-02T10:00:00Z", maxBytes: 5242880 })
    }),
    http.put(`${api}/api/files/local/token-1`, () => { calls.push("file sent"); return new HttpResponse(null, { status: 204 }) }),
    http.post(`${api}/api/catalogue/clients/:id/brands`, async ({ request }) => {
      const body = await request.json() as Record<string, unknown>
      calls.push(`register ${JSON.stringify(body)}`)
      const created: Brand = { ...gloss, id: "1a2b3c4d-5e6f-0718-293a-4b5c6d7e8f32", code: "BRD-002", name: String(body.name), productCount: 0 }
      brands.push(created)
      return HttpResponse.json(created, { status: 201 })
    }),
    http.post(`${api}/api/catalogue/brands/:id/activate`, async ({ request, params }) => {
      const body = await request.json() as { accessValidTill: string }
      calls.push(`activate ${params.id} ${JSON.stringify(body)}`)
      const brand = brands.find(item => item.id === params.id)!
      Object.assign(brand, { status: "Active", accessValidTill: body.accessValidTill })
      return HttpResponse.json(brand)
    }),
    http.post(`${api}/api/catalogue/brands/:id/revoke`, ({ params }) => {
      calls.push(`revoke ${params.id}`)
      const brand = brands.find(item => item.id === params.id)!
      Object.assign(brand, { status: "Revoked" })
      return HttpResponse.json(brand)
    }),
    http.get(`${api}/api/catalogue/brands/:id/catalogues`, () => HttpResponse.json([{
      id: "1a2b3c4d-5e6f-0718-293a-4b5c6d7e8f51", code: "CAT-001", clientId, name: "Gloss 2027", category, brand: { id: gloss.id, code: gloss.code, name: gloss.name },
      sizeBytes: 2_400_000, productCount: 12, downloadUrl: `${api}/api/files/local/cat-1`, uploadedAtUtc: "2026-03-01T09:00:00Z",
    }])),
  )
  return calls
}

const signedIn = { accessToken: fixtures.tokens().accessToken }
const png = () => new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], "thumb.png", { type: "image/png" })

describe("Brand Management", () => {
  it("lists clients from the API and opens a client's brands", async () => {
    backend()
    const { user } = renderInApp(<BrandManagement />, signedIn)

    await user.click(await screen.findByRole("button", { name: "Alpha Laminates" }))
    expect(location.hash).toBe(`#brand-management?client=${clientId}`)
    const row = (await screen.findByRole("button", { name: "Alpha Gloss" })).closest("tr")!
    expect(within(row).getByText("Decorative Laminates")).toBeInTheDocument()
    expect(within(row).getByText("Pending activation")).toBeInTheDocument()
  })

  it("adds a new product category from the Product Category list and selects it", async () => {
    backend()
    const created = { ...category, id: "1a2b3c4d-5e6f-0718-293a-4b5c6d7e8f99", name: "Test category" }
    let list = [category]
    server.use(
      http.get(`${api}/api/catalogue/categories`, () => HttpResponse.json(list)),
      http.post(`${api}/api/catalogue/categories`, () => { list = [...list, created]; return HttpResponse.json(created, { status: 201 }) }),
    )
    history.replaceState(null, "", `#brand-management?client=${clientId}`)
    const { user } = renderInApp(<BrandManagement />, signedIn)

    await user.click(await screen.findByRole("button", { name: "Add New Brand" }))
    await user.click(await screen.findByRole("button", { name: "Choose product category *" }))
    await user.click(screen.getByRole("button", { name: "Add new category" }))
    await user.type(screen.getByLabelText("New category name"), "Test category")
    await user.click(screen.getByRole("button", { name: "Add item" }))
    expect(await screen.findByRole("button", { name: "Test category" })).toBeInTheDocument()
    expect(screen.getByText(/Category thumbnail/)).toBeInTheDocument()
  })

  it("renames a category from the list, and removes one that is not in use", async () => {
    backend()
    const writes: string[] = []
    let list = [category]
    server.use(
      http.get(`${api}/api/catalogue/categories`, () => HttpResponse.json(list)),
      http.put(`${api}/api/catalogue/categories/:id`, async ({ request }) => {
        const body = await request.json() as { name: string; isActive: boolean }
        writes.push(JSON.stringify(body))
        list = body.isActive ? list.map(item => ({ ...item, name: body.name })) : []
        return HttpResponse.json({ ...category, ...body })
      }),
    )
    history.replaceState(null, "", `#brand-management?client=${clientId}`)
    const { user } = renderInApp(<BrandManagement />, signedIn)

    await user.click(await screen.findByRole("button", { name: "Add New Brand" }))
    await user.click(await screen.findByRole("button", { name: "Choose product category *" }))
    await user.click(screen.getByRole("button", { name: `Edit ${category.name}` }))
    const box = screen.getByLabelText(`Rename ${category.name}`)
    await user.clear(box)
    await user.type(box, "Decorative Laminate")
    await user.click(screen.getByRole("button", { name: /^Save$/ }))
    expect(await screen.findByRole("radio", { name: "Decorative Laminate" })).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Delete Decorative Laminate" }))
    await user.click(screen.getByRole("button", { name: /^Remove$/ }))
    await vi.waitFor(() => expect(screen.queryByRole("radio", { name: "Decorative Laminate" })).not.toBeInTheDocument())
    expect(writes).toEqual([
      expect.stringContaining('"name":"Decorative Laminate"'),
      expect.stringContaining('"isActive":false'),
    ])
  })

  it("shows the API's reason when a category in use can't be removed", async () => {
    backend()
    server.use(http.put(`${api}/api/catalogue/categories/:id`, () => HttpResponse.json(
      { title: "Conflict", status: 409, detail: "'Decorative Laminates' is used by a brand or product, so it can't be removed.", code: "catalogue.category_in_use" }, { status: 409 })))
    history.replaceState(null, "", `#brand-management?client=${clientId}`)
    const { user } = renderInApp(<BrandManagement />, signedIn)

    await user.click(await screen.findByRole("button", { name: "Add New Brand" }))
    await user.click(await screen.findByRole("button", { name: "Choose product category *" }))
    await user.click(screen.getByRole("button", { name: `Delete ${category.name}` }))
    await user.click(screen.getByRole("button", { name: /^Remove$/ }))
    expect(await screen.findByRole("alert")).toHaveTextContent("is used by a brand or product")
  })

  it("registers a brand with categories and an uploaded thumbnail", async () => {
    const calls = backend()
    history.replaceState(null, "", `#brand-management?client=${clientId}`)
    const { user } = renderInApp(<BrandManagement />, signedIn)

    await user.click(await screen.findByRole("button", { name: "Add New Brand" }))
    await user.type(screen.getByLabelText("Brand Name *"), "Alpha Matt")
    fireEvent.change(screen.getByLabelText("Brand Access Validity Date *"), { target: { value: "2099-12-31" } })
    await user.click(screen.getByRole("button", { name: "Save Brand" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Choose the product category.")

    await user.click(await screen.findByRole("button", { name: "Choose product category *" }))
    await user.click(await screen.findByRole("radio", { name: "Decorative Laminates" }))
    await user.upload(screen.getByLabelText("Thumbnail Image"), png())
    await user.click(screen.getByRole("button", { name: "Save Brand" }))

    expect(await screen.findByText("Alpha Matt added (BRD-002). Activate access when ready.")).toBeInTheDocument()
    expect(await screen.findByRole("button", { name: "Alpha Matt" })).toBeInTheDocument()
    expect(calls).toEqual([
      'ticket {"purpose":"brand-thumbnail","fileName":"thumb.png","contentType":"image/png","sizeBytes":8}',
      "file sent",
      `register ${JSON.stringify({ name: "Alpha Matt", categoryIds: [category.id], onboardedOn: new Date().toLocaleDateString("en-CA"), accessValidTill: "2099-12-31", thumbnailUploadKey: "tmp/thumb-1" })}`,
    ])
  })

  it("activates a pending brand until the chosen date", async () => {
    const calls = backend()
    history.replaceState(null, "", `#brand-management?client=${clientId}`)
    const { user } = renderInApp(<BrandManagement />, signedIn)

    await user.click(await screen.findByRole("button", { name: "Activate" }))
    fireEvent.change(screen.getByLabelText("Activate access until"), { target: { value: "2099-06-30" } })
    await user.click(screen.getByRole("button", { name: "Save access" }))

    expect(await screen.findByText(/Alpha Gloss access is active until/)).toBeInTheDocument()
    expect(calls).toEqual([`activate ${gloss.id} {"accessValidTill":"2099-06-30"}`])
    expect(await screen.findByRole("button", { name: "Renew" })).toBeInTheDocument()
  })

  it("revokes an active brand after a confirmation and offers to restore it", async () => {
    const calls = backend()
    history.replaceState(null, "", `#brand-management?client=${clientId}`)
    const { user } = renderInApp(<BrandManagement />, signedIn)

    await user.click(await screen.findByRole("button", { name: "Activate" }))
    fireEvent.change(screen.getByLabelText("Activate access until"), { target: { value: "2099-06-30" } })
    await user.click(screen.getByRole("button", { name: "Save access" }))
    await user.click(await screen.findByRole("button", { name: "Revoke access" }))
    expect(await screen.findByText("Revoke Alpha Gloss?")).toBeInTheDocument()
    expect(calls).toEqual([`activate ${gloss.id} {"accessValidTill":"2099-06-30"}`])
    await user.click(screen.getByRole("button", { name: "Yes, revoke access" }))

    expect(await screen.findByText(/Alpha Gloss access is revoked/)).toBeInTheDocument()
    expect(calls).toEqual([`activate ${gloss.id} {"accessValidTill":"2099-06-30"}`, `revoke ${gloss.id}`])
    expect(await screen.findByRole("button", { name: "Restore" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Revoke access" })).not.toBeInTheDocument()
  })

  it("lists a brand's e-catalogues", async () => {
    backend()
    history.replaceState(null, "", `#brand-management?client=${clientId}&brand=${gloss.id}`)
    renderInApp(<BrandManagement />, signedIn)

    const row = (await screen.findByText("CAT-001")).closest("tr")!
    expect(within(row).getByText("Gloss 2027")).toBeInTheDocument()
    expect(within(row).getByText("12")).toBeInTheDocument()
    expect(within(row).getByRole("button", { name: "PDF · 2.4 MB" })).toBeInTheDocument()
  })
})
