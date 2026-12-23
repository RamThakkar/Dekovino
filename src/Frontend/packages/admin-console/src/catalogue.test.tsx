import { vi } from "vitest"
import { afterEach, describe, expect, it, http, HttpResponse, screen, setupMockServer, waitFor, within } from "@dekovino/testing"
import { fixtures, renderInApp, testApiBaseUrl as api } from "@dekovino/app-shell/testing"
import type { Banner, Brand, Category, ECatalogue, Product } from "@dekovino/api-client"
import { BannerConsole } from "./BannerConsole"
import { CategoryConsole } from "./CategoryConsole"
import { ECatalogueConsole } from "./ECatalogueConsole"
import { ProductConsole } from "./ProductConsole"

// jsdom can't draw PDFs, so the PDF.js part of the viewer is replaced; the popup itself is real.
vi.mock("../../portal-kit/src/pdf-document", async () => {
  const { PdfShell } = await import("../../portal-kit/src/pdf-shell")
  return { default: (props: Omit<Parameters<typeof PdfShell>[0], "children">) => <PdfShell {...props}><p>Pages of {props.file.title}</p></PdfShell> }
})

const Icon = () => null
const areas = ["Products", "Banners", "Catalogues", "Categories", "Clients", "Brands"]
const admin = fixtures.user({ permissions: areas.flatMap(area => ["View", "Add", "Edit"].map(action => `SuperAdmin.${area}.${action}`)) })
const signedIn = { accessToken: fixtures.tokens().accessToken }
const id = (n: number) => `1a2b3c4d-5e6f-0718-293a-4b5c6d7e8f${String(n).padStart(2, "0")}`

const clientId = id(1)
const decorative: Category = { id: id(41), slug: "decorative", name: "Decorative Laminates", sortOrder: 1, isActive: true }
const compact: Category = { id: id(42), slug: "compact", name: "Compact Laminates", sortOrder: 2, isActive: false }
const gloss: Brand = {
  id: id(31), code: "BRD-001", clientId, name: "Alpha Gloss", categories: [decorative], onboardedOn: "2026-01-10",
  accessValidTill: "2099-01-10", status: "Active", thumbnailUrl: null, productCount: 1,
}
const oak: Product = {
  id: id(51), code: "PRD-0001", clientId, category: decorative, brand: { id: gloss.id, code: gloss.code, name: gloss.name }, catalogue: null,
  name: "Woodgrain Oak", designCode: "ALP-001", group: "Woodgrains", description: null, dimensions: "8 ft × 4 ft", finishes: ["Matt"],
  quantity: 120, discountType: null, discountValue: null, status: "Published", imageUrl: `${api}/files/oak.png`, thumbnailUrl: null, updatedAtUtc: "2026-11-01T09:00:00Z",
}
const hero: Banner = {
  id: id(61), code: "BNR-001", name: "Monsoon offer", description: null, actionLabel: "Explore", link: "#catalogue", sequence: 1,
  expiresOn: null, status: "Published", imageUrl: `${api}/files/hero.png`, updatedAtUtc: "2026-11-01T09:00:00Z",
}
const pdf: ECatalogue = {
  id: id(71), code: "CAT-001", clientId, name: "Gloss 2027", category: decorative, brand: { id: gloss.id, code: gloss.code, name: gloss.name },
  sizeBytes: 2_400_000, productCount: 12, downloadUrl: `${api}/files/gloss.pdf`, uploadedAtUtc: "2026-11-01T09:00:00Z",
}

const paged = <T,>(items: T[]) => ({ items, totalCount: items.length, pageNumber: 1, pageSize: 100, totalPages: 1 })
const server = setupMockServer()
afterEach(() => { history.replaceState(null, "", "/") })

/** A small catalogue backend: answers like the API and records every write. */
function backend(user = admin) {
  const calls: string[] = []
  const log = async (request: Request) => {
    const body = request.method === "DELETE" ? "" : ` ${await request.text()}`
    calls.push(`${request.method} ${new URL(request.url).pathname}${body}`)
  }
  server.use(
    http.get(`${api}/api/auth/me`, () => HttpResponse.json(user)),
    http.get(`${api}/api/partners/clients`, () => HttpResponse.json(paged([{ id: clientId, code: "CLI-0001", name: "Alpha Laminates", email: null, status: "Active", onboardedOn: "2026-01-10", accessValidTill: null, isAccessExpired: false, dealerCount: 2 }]))),
    http.get(`${api}/api/partners/clients/:id`, () => HttpResponse.json({
      id: clientId, code: "CLI-0001", name: "Alpha Laminates", email: null, gst: null, enquiryMobile: null, salesMobile: null, status: "Active",
      onboardedOn: "2026-01-10", accessValidTill: null, isAccessExpired: false, dealerCount: 2, hasSignIn: true, idProofUrl: null, createdAtUtc: "2026-01-10T09:00:00Z",
    })),
    http.get(`${api}/api/catalogue/categories`, ({ request }) =>
      HttpResponse.json(new URL(request.url).searchParams.get("includeInactive") === "true" ? [decorative, compact] : [decorative])),
    http.get(`${api}/api/catalogue/clients/:id/brands`, () => HttpResponse.json(paged([gloss]))),
    http.get(`${api}/api/catalogue/clients/:id/products`, ({ request }) => {
      calls.push(`GET products ${new URL(request.url).search}`)
      return HttpResponse.json(paged([oak]))
    }),
    http.get(`${api}/api/catalogue/clients/:id/products/groups`, () => HttpResponse.json(["Woodgrains"])),
    http.get(`${api}/api/catalogue/products/:id`, () => HttpResponse.json(oak)),
    http.get(`${api}/api/catalogue/clients/:id/e-catalogues`, () => HttpResponse.json(paged([pdf]))),
    http.get(`${api}/api/catalogue/banners`, () => HttpResponse.json(paged([hero]))),
    http.post(`${api}/api/files/uploads`, async ({ request }) => {
      const ticket = await request.json() as { purpose: string }
      calls.push(`upload ${ticket.purpose}`)
      return HttpResponse.json({ uploadKey: `tmp/${ticket.purpose}`, url: `${api}/api/files/local/token`, method: "PUT", headers: {}, expiresAtUtc: "2099-01-01T00:00:00Z", maxBytes: 12582912 })
    }),
    http.put(`${api}/api/files/local/token`, () => new HttpResponse(null, { status: 204 })),
    http.post(`${api}/api/catalogue/clients/:id/products`, async ({ request }) => { await log(request); return HttpResponse.json({ ...oak, id: id(52), code: "PRD-0002", name: "Soft Stone" }, { status: 201 }) }),
    http.delete(`${api}/api/catalogue/products/:id`, async ({ request }) => { await log(request); return new HttpResponse(null, { status: 204 }) }),
    http.post(`${api}/api/catalogue/banners`, async ({ request }) => { await log(request); return HttpResponse.json({ ...hero, id: id(62), code: "BNR-002", name: "Festive range" }, { status: 201 }) }),
    http.post(`${api}/api/catalogue/clients/:id/e-catalogues`, async ({ request }) => { await log(request); return HttpResponse.json({ ...pdf, id: id(72), code: "CAT-002", name: "Matt 2027" }, { status: 201 }) }),
    http.post(`${api}/api/catalogue/categories`, async ({ request }) => { await log(request); return HttpResponse.json({ ...compact, id: id(43), name: "Acrylic Sheets", slug: "acrylic-sheets", isActive: true }, { status: 201 }) }),
    http.put(`${api}/api/catalogue/categories/:id`, async ({ request }) => { await log(request); return HttpResponse.json({ ...decorative, isActive: false }) }),
  )
  return calls
}

const conflict = (detail: string) => HttpResponse.json({ status: 409, title: "Conflict", detail }, { status: 409 })
const png = () => new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], "design.png", { type: "image/png" })

const inTenDays = () => { const date = new Date(); date.setDate(date.getDate() + 10); return date.toLocaleDateString("en-CA") }

describe("Products", () => {
  it("goes client > category > brand, then lists the brand's products with filters and sort", async () => {
    const calls = backend()
    const { user } = renderInApp(<ProductConsole Icon={Icon} />, signedIn)

    await user.click(await screen.findByRole("button", { name: /Alpha Laminates/ }))
    expect(await screen.findByRole("heading", { name: "Alpha Laminates categories" })).toBeInTheDocument()
    await user.click(await screen.findByRole("button", { name: /Decorative Laminates.*1 product · 1 brand/ }))
    expect(await screen.findByRole("heading", { name: "Decorative Laminates brands" })).toBeInTheDocument()
    await user.click(await screen.findByRole("button", { name: /Alpha Gloss.*BRD-001/ }))
    expect(await screen.findByRole("heading", { name: "Alpha Gloss products" })).toBeInTheDocument()
    expect(location.hash).toBe(`#products?client=${clientId}&category=${decorative.id}&brand=${gloss.id}`)

    const library = await screen.findByRole("region", { name: "Products" })
    expect(within(library).getByRole("button", { name: "Open Woodgrain Oak" })).toBeInTheDocument()
    expect(screen.getByText("surfaces in your catalogue")).toBeInTheDocument()
    expect(screen.queryByLabelText("Filter by surface group")).not.toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText("Filter by status"), "Draft")
    await user.selectOptions(screen.getByLabelText("Sort products"), "Name A–Z")
    const scope = `categoryId=${decorative.id}&brandId=${gloss.id}`
    await waitFor(() => expect(calls).toContain(`GET products ?${scope}&pageNumber=1&pageSize=12&status=Draft&sort=Name`))
    await user.click(screen.getByRole("button", { name: "Gallery view" }))
    expect(await screen.findByRole("button", { name: "Edit Woodgrain Oak" })).toBeInTheDocument()
  })

  it("adds a product in the brand on screen: the image is uploaded first, then the product is saved with its key", async () => {
    const calls = backend()
    history.replaceState(null, "", `#products?client=${clientId}&category=${decorative.id}&brand=${gloss.id}`)
    const { user } = renderInApp(<ProductConsole Icon={Icon} />, signedIn)

    await user.click(await screen.findByRole("button", { name: "Add product" }))
    await user.type(screen.getByLabelText("Name"), "Soft Stone")
    await user.type(screen.getByLabelText("Design ID"), "ALP-002")
    await user.click(screen.getByRole("button", { name: "Save changes" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Attach the product image.")

    await user.click(screen.getByText("Choose finishes"))
    await user.click(screen.getByLabelText(/Suede/))
    await user.click(screen.getByLabelText(/Gloss/))
    await user.type(screen.getByLabelText("Available Qty"), "64")
    await user.selectOptions(screen.getByLabelText("Discount applicable"), "Yes")
    await user.type(screen.getByLabelText("Discount value"), "10")
    await user.upload(screen.getByLabelText("Image 1"), png())
    await user.click(screen.getByRole("button", { name: "Save changes" }))

    expect(await screen.findByText("Product Soft Stone created.")).toBeInTheDocument()
    expect(location.hash).toBe(`#products?client=${clientId}&category=${decorative.id}&brand=${gloss.id}&record=${id(52)}`)
    const writes = calls.filter(call => !call.startsWith("GET"))
    expect(writes[0]).toBe("upload product-image")
    expect(JSON.parse(writes[1]!.replace(`POST /api/catalogue/clients/${clientId}/products `, ""))).toEqual({
      categoryId: decorative.id, brandId: gloss.id, catalogueId: null, name: "Soft Stone", designCode: "ALP-002", group: null,
      description: null, dimensions: null, finishes: ["Suede", "Gloss"], quantity: 64, discountType: "Percentage", discountValue: 10,
      status: "Draft", imageUploadKey: "tmp/product-image", thumbnailUploadKey: null, fullSheetUploadKey: null,
    })
  })

  it("shows the API's conflict when the design code is taken", async () => {
    backend()
    server.use(http.post(`${api}/api/catalogue/clients/:id/products`, () => conflict("Design code 'ALP-001' is already used by another product of this client.")))
    history.replaceState(null, "", `#products?client=${clientId}&category=${decorative.id}&brand=${gloss.id}`)
    const { user } = renderInApp(<ProductConsole Icon={Icon} />, signedIn)

    await user.click(await screen.findByRole("button", { name: "Add product" }))
    await user.type(screen.getByLabelText("Name"), "Copy")
    await user.type(screen.getByLabelText("Design ID"), "ALP-001")
    await user.upload(screen.getByLabelText("Image 1"), png())
    await user.click(screen.getByRole("button", { name: "Save changes" }))

    expect(await screen.findByRole("alert")).toHaveTextContent("Design code 'ALP-001' is already used")
    expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled()
  })

  it("imports products from a CSV with their images; nothing is saved when a row is wrong", async () => {
    const calls = backend()
    history.replaceState(null, "", `#products?client=${clientId}&category=${decorative.id}&brand=${gloss.id}`)
    const { user } = renderInApp(<ProductConsole Icon={Icon} />, signedIn)
    const csv = (text: string) => new File([text], "products.csv", { type: "text/csv" })
    const image = (name: string) => new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], name, { type: "image/png" })

    await user.click(await screen.findByRole("button", { name: "Import CSV" }))
    await user.upload(screen.getByLabelText("Products CSV"), csv("name,designCode,image\nSoft Stone,ALP-002,soft.png\nAsh Grey,ALP-003,missing.png\n"))
    await user.upload(screen.getByLabelText("Product images"), [image("soft.png")])
    await user.click(screen.getByRole("button", { name: "Import products" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Row 3: the image missing.png is not among the chosen images.")
    expect(calls.filter(call => !call.startsWith("GET"))).toEqual([])

    await user.upload(screen.getByLabelText("Products CSV"), csv("name,designCode,finishes,status,image\nSoft Stone,ALP-002,Matt;Gloss,Published,soft.png\n"))
    await user.click(screen.getByRole("button", { name: "Import products" }))
    expect(await screen.findByText("1 of 1 products imported.")).toBeInTheDocument()
    const writes = calls.filter(call => !call.startsWith("GET"))
    expect(writes[0]).toBe("upload product-image")
    expect(JSON.parse(writes[1]!.replace(`POST /api/catalogue/clients/${clientId}/products `, ""))).toMatchObject({
      categoryId: decorative.id, brandId: gloss.id, name: "Soft Stone", designCode: "ALP-002", finishes: ["Matt", "Gloss"], status: "Published",
      imageUploadKey: "tmp/product-image",
    })
  })

  it("removes a product after confirmation", async () => {
    const calls = backend()
    history.replaceState(null, "", `#products?client=${clientId}&record=${oak.id}`)
    const { user } = renderInApp(<ProductConsole Icon={Icon} />, signedIn)

    expect(within(await screen.findByLabelText("Product details")).getByText("Dimensions")).toBeInTheDocument()
    expect(screen.queryByText("Surface group")).not.toBeInTheDocument()
    expect(screen.getByRole("img", { name: "Woodgrain Oak design" })).toHaveAttribute("src", oak.imageUrl)
    await user.click(screen.getByRole("button", { name: "Remove product" }))
    await user.click(screen.getByRole("button", { name: "Confirm removal" }))

    expect(await screen.findByText("Product Woodgrain Oak deleted.")).toBeInTheDocument()
    expect(calls).toContain(`DELETE /api/catalogue/products/${oak.id}`)
    expect(location.hash).toBe(`#products?client=${clientId}`)
  })

  it("shows only a notice without the Products permission", async () => {
    backend(fixtures.user({ permissions: ["SuperAdmin.Overview.View"] }))
    renderInApp(<ProductConsole Icon={Icon} />, signedIn)
    expect(await screen.findByRole("heading", { name: "Access restricted" })).toBeInTheDocument()
  })
})

describe("Banners", () => {
  it("lists banners and adds one with its image, after checking the link", async () => {
    const calls = backend()
    const { user } = renderInApp(<BannerConsole Icon={Icon} />, signedIn)

    expect(within(await screen.findByRole("region", { name: "Banners" })).getByText("Monsoon offer")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Add banner" }))
    await user.type(screen.getByLabelText("Name"), "Festive range")
    await user.type(screen.getByLabelText("Destination"), "https://example.com")
    await user.upload(screen.getByLabelText("Banner image"), png())
    await user.click(screen.getByRole("button", { name: "Save banner" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Use an internal storefront link such as #catalogue.")

    await user.clear(screen.getByLabelText("Destination"))
    await user.type(screen.getByLabelText("Destination"), "#offers")
    await user.click(screen.getByRole("button", { name: "Save banner" }))

    expect(await screen.findByText("Banner Festive range created.")).toBeInTheDocument()
    expect(calls.filter(call => !call.startsWith("GET"))).toEqual([
      "upload banner-image",
      `POST /api/catalogue/banners ${JSON.stringify({ name: "Festive range", description: null, actionLabel: null, link: "#offers", sequence: 1, expiresOn: inTenDays(), status: "Draft", imageUploadKey: "tmp/banner-image" })}`,
    ])
  })

  it("shows the API's reason when it refuses the banner", async () => {
    backend()
    server.use(http.post(`${api}/api/catalogue/banners`, () => HttpResponse.json(
      { status: 400, title: "Bad Request", detail: "The expiry date cannot be in the past.", errorCode: "catalogue.banner_expiry_in_past" }, { status: 400 })))
    const { user } = renderInApp(<BannerConsole Icon={Icon} />, signedIn)

    await user.click(await screen.findByRole("button", { name: "Add banner" }))
    await user.type(screen.getByLabelText("Name"), "Old offer")
    await user.upload(screen.getByLabelText("Banner image"), png())
    await user.click(screen.getByRole("button", { name: "Save banner" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("The expiry date cannot be in the past.")
  })
})

describe("E-catalogues", () => {
  it("lists a client's catalogue PDFs and uploads a new one for a category and brand", async () => {
    const calls = backend()
    history.replaceState(null, "", `#catalogues?client=${clientId}`)
    const { user } = renderInApp(<ECatalogueConsole Icon={Icon} />, signedIn)

    const table = await screen.findByRole("region", { name: "E-catalogues" })
    const open = within(table).getByRole("button", { name: /Open PDF · 2.4 MB/ })
    await user.click(open)
    const viewer = await screen.findByRole("dialog", { name: pdf.name })
    expect(await within(viewer).findByText(`Pages of ${pdf.name}`)).toBeInTheDocument()
    expect(within(viewer).getByText(`${pdf.brand!.name} · ${pdf.category!.name}`)).toBeInTheDocument()
    expect(within(viewer).getByRole("link", { name: "Download PDF" })).toHaveAttribute("href", pdf.downloadUrl)
    expect(within(viewer).getByRole("button", { name: "Close" })).toHaveFocus()
    await user.keyboard("{Escape}")
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    expect(open).toHaveFocus()

    await user.click(screen.getByRole("button", { name: "Upload e-catalogue" }))
    expect(await screen.findByText("Product Category is required.")).toBeInTheDocument()
    expect(screen.getByText("Brand is required.")).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText("Product Category"), "Decorative Laminates")
    await user.selectOptions(await screen.findByLabelText("Brand"), "Alpha Gloss (BRD-001)")
    await user.type(screen.getByLabelText("Catalogue name (optional)"), "Matt 2027")
    await user.upload(screen.getByLabelText("Upload File"), new File(["%PDF-1.4"], "matt.pdf", { type: "application/pdf" }))
    await user.click(screen.getByRole("button", { name: "Upload e-catalogue" }))

    expect(await screen.findByText("Matt 2027 uploaded (CAT-002).")).toBeInTheDocument()
    expect(calls.filter(call => !call.startsWith("GET"))).toEqual([
      "upload e-catalogue",
      `POST /api/catalogue/clients/${clientId}/e-catalogues ${JSON.stringify({ categoryId: decorative.id, brandId: gloss.id, name: "Matt 2027", uploadKey: "tmp/e-catalogue" })}`,
    ])
  })
})

describe("Product categories", () => {
  it("lists inactive categories too, adds one and switches one off", async () => {
    const calls = backend()
    const { user } = renderInApp(<CategoryConsole Icon={Icon} />, signedIn)

    const table = await screen.findByRole("region", { name: "Categories" })
    expect(within(table).getByText("Inactive")).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Add category" }))
    await user.type(screen.getByLabelText("Category name"), "Acrylic Sheets")
    await user.click(screen.getByRole("button", { name: "Save category" }))
    expect(await screen.findByText("Category Acrylic Sheets created.")).toBeInTheDocument()

    await user.click(await screen.findByRole("button", { name: "View details for Decorative Laminates" }))
    await user.click(screen.getByLabelText("Active"))
    await user.click(screen.getByRole("button", { name: "Save category" }))
    expect(await screen.findByText("Category Decorative Laminates updated.")).toBeInTheDocument()

    expect(calls.filter(call => !call.startsWith("GET"))).toEqual([
      `POST /api/catalogue/categories ${JSON.stringify({ name: "Acrylic Sheets", slug: null, sortOrder: 0 })}`,
      `PUT /api/catalogue/categories/${decorative.id} ${JSON.stringify({ name: "Decorative Laminates", sortOrder: 1, isActive: false })}`,
    ])
  })

  it("shows the API's conflict for a duplicate name", async () => {
    backend()
    server.use(http.post(`${api}/api/catalogue/categories`, () => conflict("A category named 'Decorative Laminates' or with that id already exists.")))
    const { user } = renderInApp(<CategoryConsole Icon={Icon} />, signedIn)

    await user.click(await screen.findByRole("button", { name: "Add category" }))
    await user.type(screen.getByLabelText("Category name"), "Decorative Laminates")
    await user.click(screen.getByRole("button", { name: "Save category" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("already exists")
  })
})
