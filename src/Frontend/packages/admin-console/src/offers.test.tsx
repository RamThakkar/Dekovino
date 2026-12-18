import { afterEach, describe, expect, it, fireEvent, http, HttpResponse, screen, setupMockServer, waitFor, within } from "@dekovino/testing"
import { fixtures, renderInApp, testApiBaseUrl as api } from "@dekovino/app-shell/testing"
import type { Package, Promotion } from "@dekovino/api-client"
import { PackageConsole } from "./PackageConsole"
import { PromotionConsole } from "./PromotionConsole"

const Icon = () => null
const areas = ["PromoCodes", "DiscountedRanges", "Packages", "Clients", "Brands", "Products", "Catalogues"]
const admin = fixtures.user({ permissions: areas.flatMap(area => ["View", "Add", "Edit"].map(action => `SuperAdmin.${area}.${action}`)) })
const signedIn = { accessToken: fixtures.tokens().accessToken }
const id = (n: number) => `1a2b3c4d-5e6f-0718-293a-4b5c6d7e8f${String(n).padStart(2, "0")}`
const clientId = id(1)
const decorative = { id: id(41), slug: "decorative", name: "Decorative Laminates", sortOrder: 1, isActive: true }
const gloss = { id: id(31), code: "BRD-001", clientId, name: "Alpha Gloss", categories: [decorative], onboardedOn: "2026-01-10", accessValidTill: "2099-01-10", status: "Active", thumbnailUrl: null, productCount: 1 }
const oak = {
  id: id(51), code: "PRD-0001", clientId, category: decorative, brand: { id: gloss.id, code: gloss.code, name: gloss.name }, catalogue: null,
  name: "Woodgrain Oak", designCode: "ALP-001", group: "Woodgrains", description: null, dimensions: null, finishes: [], quantity: null,
  discountType: null, discountValue: null, status: "Published", imageUrl: `${api}/files/oak.png`, thumbnailUrl: null, updatedAtUtc: "2026-11-01T09:00:00Z",
}
const pdf = { id: id(71), code: "CAT-001", clientId, name: "Gloss 2027", category: decorative, brand: { id: gloss.id, code: gloss.code, name: gloss.name }, sizeBytes: 1000, productCount: 1, downloadUrl: `${api}/files/g.pdf`, uploadedAtUtc: "2026-11-01T09:00:00Z" }
const monsoon: Promotion = {
  id: id(61), code: "PRM-0001", kind: "PromoCode", name: "Monsoon 10", discountType: "Percentage", discountValue: 10, validTill: "2099-06-30",
  condition: null, status: "Active", client: { id: clientId, name: "Alpha Laminates" }, category: { id: decorative.id, name: decorative.name },
  brand: { id: gloss.id, name: gloss.name }, product: { id: oak.id, name: oak.name }, catalogue: null, updatedAtUtc: "2026-11-01T09:00:00Z",
}
const basic: Package = { id: id(81), code: "PKG-0001", name: "Room visualization", description: null, price: 499, currency: "INR", validityDays: 30, isActive: true }

const paged = <T,>(items: T[]) => ({ items, totalCount: items.length, pageNumber: 1, pageSize: 100, totalPages: 1 })
const server = setupMockServer()
afterEach(() => { history.replaceState(null, "", "/") })

function backend(user = admin) {
  const calls: string[] = []
  const log = async (request: Request) => {
    const body = request.method === "DELETE" ? "" : ` ${await request.text()}`
    calls.push(`${request.method} ${new URL(request.url).pathname}${body}`)
  }
  server.use(
    http.get(`${api}/api/auth/me`, () => HttpResponse.json(user)),
    http.get(`${api}/api/partners/clients`, () => HttpResponse.json(paged([{ id: clientId, code: "CLI-0001", name: "Alpha Laminates", email: null, status: "Active", onboardedOn: "2026-01-10", accessValidTill: null, isAccessExpired: false, dealerCount: 2 }]))),
    http.get(`${api}/api/catalogue/categories`, () => HttpResponse.json([decorative])),
    http.get(`${api}/api/catalogue/clients/:id/brands`, () => HttpResponse.json(paged([gloss]))),
    http.get(`${api}/api/catalogue/clients/:id/products`, () => HttpResponse.json(paged([oak]))),
    http.get(`${api}/api/catalogue/clients/:id/e-catalogues`, () => HttpResponse.json(paged([pdf]))),
    http.get(`${api}/api/marketing/:kind`, ({ request }) => { calls.push(`GET list ${new URL(request.url).search}`); return HttpResponse.json(paged([monsoon])) }),
    http.get(`${api}/api/marketing/:kind/:id`, () => HttpResponse.json(monsoon)),
    http.post(`${api}/api/marketing/:kind`, async ({ request, params }) => {
      await log(request)
      return HttpResponse.json({ ...monsoon, id: id(62), code: "PRM-0002", name: "Festive 500", kind: params.kind === "discounted-ranges" ? "DiscountedRange" : "PromoCode" }, { status: 201 })
    }),
    http.put(`${api}/api/marketing/:kind/:id`, async ({ request }) => { await log(request); return HttpResponse.json(monsoon) }),
    http.delete(`${api}/api/marketing/:kind/:id`, async ({ request }) => { await log(request); return new HttpResponse(null, { status: 204 }) }),
    http.get(`${api}/api/billing/packages`, () => HttpResponse.json(paged([basic]))),
    http.post(`${api}/api/billing/packages`, async ({ request }) => { await log(request); return HttpResponse.json({ ...basic, id: id(82), code: "PKG-0002", name: "Pro design", price: 1499 }, { status: 201 }) }),
    http.put(`${api}/api/billing/packages/:id`, async ({ request }) => { await log(request); return HttpResponse.json({ ...basic, isActive: false }) }),
  )
  return calls
}

const conflict = (detail: string) => HttpResponse.json({ status: 409, title: "Conflict", detail }, { status: 409 })
const writes = (calls: string[]) => calls.filter(call => !call.startsWith("GET"))

/** Fills the "Applies to" levels: client, category, brand, product (each list loads from the API). */
async function chooseScope(user: ReturnType<typeof renderInApp>["user"]) {
  await user.selectOptions(await screen.findByLabelText("Client"), "Alpha Laminates")
  await user.selectOptions(screen.getByLabelText("Product Category"), "Decorative Laminates")
  await waitFor(() => expect(screen.getByLabelText("Brand")).toBeEnabled())
  await user.selectOptions(screen.getByLabelText("Brand"), "Alpha Gloss (BRD-001)")
  await waitFor(() => expect(within(screen.getByLabelText("Product")).getByText("Woodgrain Oak (ALP-001)")).toBeInTheDocument())
  await user.selectOptions(screen.getByLabelText("Product"), "Woodgrain Oak (ALP-001)")
}

describe("Promo codes", () => {
  it("lists promo codes from the API and filters by status and client", async () => {
    const calls = backend()
    const { user } = renderInApp(<PromotionConsole kind="promo-codes" Icon={Icon} />, signedIn)

    const table = await screen.findByRole("region", { name: "Promo codes" })
    expect(within(table).getByText(/PRM-0001 · .* · 10%/)).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText("Status"), "Expired")
    await user.selectOptions(screen.getByLabelText("Client"), "Alpha Laminates")
    await waitFor(() => expect(calls.at(-1)).toBe(`GET list ?pageSize=12&pageNumber=1&status=Expired&clientId=${clientId}`))
  })

  it("adds a promo code for a client's product; the e-catalogue is optional", async () => {
    const calls = backend()
    const { user } = renderInApp(<PromotionConsole kind="promo-codes" Icon={Icon} />, signedIn)

    await user.click(await screen.findByRole("button", { name: "Add promo code" }))
    await user.type(screen.getByLabelText("Offer name"), "Festive 500")
    await user.click(screen.getByRole("button", { name: "Save changes" }))
    expect((await screen.findAllByRole("alert")).length).toBeGreaterThan(0)
    expect(screen.getByLabelText("Client")).toHaveAttribute("aria-invalid", "true")

    await chooseScope(user)
    await user.selectOptions(screen.getByLabelText("Discount type"), "Amount (₹)")
    await user.type(screen.getByLabelText("Discount value"), "500")
    fireEvent.change(screen.getByLabelText("Expiry Date"), { target: { value: "2099-12-31" } })
    await user.type(screen.getByLabelText("Eligibility conditions"), "Orders over ₹10,000")
    await user.click(screen.getByRole("button", { name: "Save changes" }))

    expect(await screen.findByText("Promotion Festive 500 created (PRM-0002).")).toBeInTheDocument()
    expect(location.hash).toBe(`#offers?record=${id(62)}`)
    expect(writes(calls)).toEqual([`POST /api/marketing/promo-codes ${JSON.stringify({
      clientId, name: "Festive 500", discountType: "Amount", discountValue: 500, validTill: "2099-12-31", condition: "Orders over ₹10,000",
      categoryId: decorative.id, brandId: gloss.id, productId: oak.id, catalogueId: null,
    })}`])
  })

  it("refuses a promo code with a ₹0 discount before sending", async () => {
    const calls = backend()
    const { user } = renderInApp(<PromotionConsole kind="promo-codes" Icon={Icon} />, signedIn)

    await user.click(await screen.findByRole("button", { name: "Add promo code" }))
    await user.type(screen.getByLabelText("Offer name"), "Free 0")
    await chooseScope(user)
    await user.type(screen.getByLabelText("Discount value"), "0")
    fireEvent.change(screen.getByLabelText("Expiry Date"), { target: { value: "2099-12-31" } })
    await user.click(screen.getByRole("button", { name: "Save changes" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Enter a discount of more than 0.")
    expect(writes(calls)).toEqual([])
  })

  it("refuses a percentage over 100 before sending, and shows the API's name conflict", async () => {
    backend()
    server.use(http.post(`${api}/api/marketing/:kind`, () => conflict("This client already has a promotion named 'Monsoon 10'.")))
    const { user } = renderInApp(<PromotionConsole kind="promo-codes" Icon={Icon} />, signedIn)

    await user.click(await screen.findByRole("button", { name: "Add promo code" }))
    await user.type(screen.getByLabelText("Offer name"), "Monsoon 10")
    await chooseScope(user)
    await user.type(screen.getByLabelText("Discount value"), "150")
    fireEvent.change(screen.getByLabelText("Expiry Date"), { target: { value: "2099-12-31" } })
    await user.click(screen.getByRole("button", { name: "Save changes" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("a percentage is at most 100")

    await user.clear(screen.getByLabelText("Discount value"))
    await user.type(screen.getByLabelText("Discount value"), "10")
    await user.click(screen.getByRole("button", { name: "Save changes" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("already has a promotion named 'Monsoon 10'")
  })

  it("edits a promo code with its client locked, and removes it", async () => {
    const calls = backend()
    history.replaceState(null, "", `#offers?record=${monsoon.id}`)
    const { user } = renderInApp(<PromotionConsole kind="promo-codes" Icon={Icon} />, signedIn)

    expect(within(await screen.findByLabelText("Promo codes details")).getByText("Woodgrain Oak")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Edit details" }))
    expect(await screen.findByLabelText("Client")).toBeDisabled()
    await user.clear(screen.getByLabelText("Discount value"))
    await user.type(screen.getByLabelText("Discount value"), "15")
    await user.click(screen.getByRole("button", { name: "Save changes" }))
    expect(await screen.findByText("Promotion Monsoon 10 updated (PRM-0001).")).toBeInTheDocument()

    await user.click(await screen.findByRole("button", { name: "Remove promo code" }))
    await user.click(screen.getByRole("button", { name: "Confirm removal" }))
    expect(await screen.findByText("Promotion Monsoon 10 deleted.")).toBeInTheDocument()
    expect(location.hash).toBe("#offers")

    const [update, removal] = writes(calls)
    expect(JSON.parse(update!.replace(`PUT /api/marketing/promo-codes/${monsoon.id} `, ""))).toMatchObject({ clientId, discountValue: 15, productId: oak.id })
    expect(removal).toBe(`DELETE /api/marketing/promo-codes/${monsoon.id}`)
  })
})

describe("Discounted ranges", () => {
  it("needs the e-catalogue, then saves the range with it", async () => {
    const calls = backend()
    const { user } = renderInApp(<PromotionConsole kind="discounted-ranges" Icon={Icon} />, signedIn)

    await user.click(await screen.findByRole("button", { name: "Add range" }))
    await user.type(screen.getByLabelText("Offer name"), "Festive 500")
    await chooseScope(user)
    await user.type(screen.getByLabelText("Discount value"), "20")
    fireEvent.change(screen.getByLabelText("Expiry Date"), { target: { value: "2099-12-31" } })
    await user.click(screen.getByRole("button", { name: "Save changes" }))
    expect(await screen.findByText("Catalogue is required.")).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText("Catalogue"), "Gloss 2027")
    await user.click(screen.getByRole("button", { name: "Save changes" }))
    expect(await screen.findByText("Promotion Festive 500 created (PRM-0002).")).toBeInTheDocument()
    expect(writes(calls)[0]).toContain(`POST /api/marketing/discounted-ranges `)
    expect(writes(calls)[0]).toContain(`"catalogueId":"${pdf.id}"`)
  })

  it("shows only a notice without the DiscountedRanges permission", async () => {
    backend(fixtures.user({ permissions: ["SuperAdmin.PromoCodes.View"] }))
    renderInApp(<PromotionConsole kind="discounted-ranges" Icon={Icon} />, signedIn)
    expect(await screen.findByRole("heading", { name: "Access restricted" })).toBeInTheDocument()
  })
})

describe("Package prices", () => {
  it("lists packages, adds one after checking the price, and switches one off", async () => {
    const calls = backend()
    const { user } = renderInApp(<PackageConsole Icon={Icon} />, signedIn)

    const table = await screen.findByRole("region", { name: "Packages" })
    expect(await within(table).findByText(/₹499 · 30 days/)).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Add package" }))
    await user.type(screen.getByLabelText("Package"), "Pro design")
    await user.type(screen.getByLabelText("Price in ₹"), "0")
    await user.click(screen.getByRole("button", { name: "Save package" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Enter a price more than 0, up to ₹10 crore, with at most 2 decimals.")
    await user.clear(screen.getByLabelText("Price in ₹"))
    await user.type(screen.getByLabelText("Price in ₹"), "1499.999")
    await user.click(screen.getByRole("button", { name: "Save package" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("at most 2 decimals")
    await user.clear(screen.getByLabelText("Price in ₹"))
    await user.type(screen.getByLabelText("Price in ₹"), "1499")
    await user.click(screen.getByRole("button", { name: "Save package" }))
    expect(await screen.findByText("Package Pro design created.")).toBeInTheDocument()

    history.replaceState(null, "", `#packages?record=${basic.id}`)
    window.dispatchEvent(new HashChangeEvent("hashchange"))
    await user.click(await screen.findByRole("button", { name: "Edit details" }))
    await user.click(screen.getByLabelText(/^Active/))
    await user.click(screen.getByRole("button", { name: "Save package" }))
    expect(await screen.findByText("Package Room visualization updated.")).toBeInTheDocument()

    expect(writes(calls)).toEqual([
      `POST /api/billing/packages ${JSON.stringify({ name: "Pro design", description: null, price: 1499, validityDays: 30, isActive: true })}`,
      `PUT /api/billing/packages/${basic.id} ${JSON.stringify({ name: "Room visualization", description: null, price: 499, validityDays: 30, isActive: false })}`,
    ])
  })

  it("shows the API's conflict for a duplicate package name", async () => {
    backend()
    server.use(http.post(`${api}/api/billing/packages`, () => conflict("A package named 'Room visualization' already exists.")))
    const { user } = renderInApp(<PackageConsole Icon={Icon} />, signedIn)

    await user.click(await screen.findByRole("button", { name: "Add package" }))
    await user.type(screen.getByLabelText("Package"), "Room visualization")
    await user.type(screen.getByLabelText("Price in ₹"), "499")
    await user.click(screen.getByRole("button", { name: "Save package" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("already exists")
  })
})
