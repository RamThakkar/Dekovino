import { vi } from "vitest"
import { afterEach, beforeEach, delay, describe, expect, it, http, HttpResponse, fireEvent, screen, setupMockServer, waitFor, within } from "@dekovino/testing"
import { fixtures, renderInApp, testApiBaseUrl as api } from "@dekovino/app-shell/testing"
import { ThemeProvider } from "@dekovino/app-shell"
import type { Cart, CustomerOrder, CustomerProfile, DesignLook, DesignRequest, StoreProduct } from "@dekovino/api-client"
import App from "./App"

const id = (n: number) => `1a2b3c4d-5e6f-0718-293a-4b5c6d7e8f${String(n).padStart(2, "0")}`
const paged = <T,>(items: T[]) => ({ items, totalCount: items.length, pageNumber: 1, pageSize: 24, totalPages: 1 })
const server = setupMockServer()

// jsdom can't draw PDFs: the PDF.js part of the invoice viewer is replaced; the popup itself is real.
vi.mock("../../../packages/portal-kit/src/pdf-document", async () => {
  const { PdfShell } = await import("../../../packages/portal-kit/src/pdf-shell")
  return { default: (props: Omit<Parameters<typeof PdfShell>[0], "children">) => <PdfShell {...props}><p>Pages of {props.file.title}</p></PdfShell> }
})

// Drawing the first page needs a real browser: the cover picture comes from this stand-in (a pdf named "broken" fails).
vi.mock("../../../packages/portal-kit/src/pdf-cover-render", () => ({
  renderCover: async (url: string) => { if (url.includes("broken")) throw new Error("unreadable"); return "data:image/jpeg;base64,AAAA" },
}))

const category = { id: id(1), slug: "laminates", name: "Laminates", brandCount: 1, productCount: 1 }
const brand = { id: id(2), name: "Alpha Gloss", categoryIds: [id(1)], thumbnailUrl: null, productCount: 1, catalogueCount: 0 }
const product: StoreProduct = {
  id: id(10), name: "Woodgrain Oak", designCode: "ALP-001", group: "Woodgrain", category: { id: id(1), name: "Laminates" }, brand: { id: id(2), name: "Alpha Gloss" },
  catalogueId: null, dimensions: "8 x 4 ft", finishes: ["Matt", "Gloss"], discountType: null, discountValue: null, inStock: true,
  imageUrl: `${api}/api/files/public/oak.jpg`, thumbnailUrl: `${api}/api/files/public/oak-thumb.jpg`,
}
const walnut: StoreProduct = { ...product, id: id(11), name: "Walnut Gloss", designCode: "ALP-002", imageUrl: `${api}/api/files/public/walnut.jpg`, thumbnailUrl: `${api}/api/files/public/walnut-thumb.jpg` }
const room = (overrides: Partial<DesignRequest> = {}): DesignRequest => ({
  id: id(80), code: "DSR-0009", title: "Master bedroom", brief: null, customerName: "Asha Patel", customerMobile: null, packageId: id(81), designer: { id: id(82), name: "Meera Iyer" },
  status: "Delivered", referenceImageUrl: `${api}/api/files/local/room.jpg`, raisedAtUtc: "2026-10-01T09:00:00Z", statusChangedAtUtc: "2026-10-03T09:00:00Z", resultImageUrl: null,
  isReadyToReturn: false, startedAtUtc: "2026-10-02T09:00:00Z", deliveredAtUtc: "2026-10-03T09:00:00Z", hasReferenceImage: true, hasResultImage: false,
  hotspots: [{ id: "wall", name: "Feature wall", points: [{ x: 0.2, y: 0.2 }, { x: 0.6, y: 0.2 }, { x: 0.6, y: 0.7 }], suggestedProductIds: [product.id, id(11)], pickProductId: product.id }],
  looks: [], ...overrides,
})
const address = { id: id(20), label: "Home", recipientName: "Asha Patel", recipientMobile: "9820011001", line: "12 MG Road", city: "Ahmedabad", state: "Gujarat", pincode: "380009", isDefault: true }
const profile = (overrides: Partial<CustomerProfile> = {}): CustomerProfile => ({
  userId: id(30), mobile: "+919820011001", name: "Asha Patel", email: null, profileComplete: true, termsVersion: "2026-01", termsAcceptedAtUtc: "2026-01-01T00:00:00Z", addresses: [address], ...overrides,
})
const order = (overrides: Partial<CustomerOrder> = {}): CustomerOrder => ({
  id: id(40), code: "ORD-0042", status: "Placed", awaiting: "Dealer", route: "Dealer", productId: product.id, productName: product.name, designCode: product.designCode, brandName: "Alpha Gloss",
  finish: "Matt", quantity: 3, confirmedQuantity: null, deliveryDays: null, total: null, promoCode: null, discountAmount: null, amountPaid: null, currency: "INR",
  recipientName: "Asha Patel", recipientMobile: "9820011001", deliveryAddress: "12 MG Road, Ahmedabad", deliveryPincode: "380009",
  placedAtUtc: "2026-10-01T09:00:00Z", statusChangedAtUtc: "2026-10-01T09:00:00Z", history: [], challanUrl: null, needsReconfirmation: false, confirmationExpiresAtUtc: null, ...overrides,
})
const customerUser = fixtures.user({ email: "", fullName: "Asha Patel", roles: ["EndUser"], permissions: [] })

/** HMAC-SHA256 in hex, as the API's Fake gateway signs a checkout. */
async function hmac(secret: string, text: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"])
  return [...new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text)))].map(byte => byte.toString(16).padStart(2, "0")).join("")
}

function stubBrowser() {
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: false, media: query, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined, onchange: null, dispatchEvent: () => false }))
  vi.stubGlobal("scrollTo", () => undefined)
  // The first home visit offers to register (tested on its own below).
  sessionStorage.setItem("dk2-welcome-seen", "1")
  // jsdom has no object URLs (the invoice PDF opens from one).
  Object.assign(URL, { createObjectURL: () => "blob:invoice", revokeObjectURL: () => undefined })
}
beforeEach(stubBrowser)
afterEach(() => { vi.unstubAllGlobals(); history.replaceState(null, "", "/") })

/** The store and customer API, with the calls the storefront makes. */
/** A kitchen the designer published from the scene library. */
const kitchen = {
  id: id(90), name: "Forest green kitchen", roomType: "Kitchen", imageUrl: `${api}/api/files/public/kitchen.jpg`,
  hotspots: [{ id: "upper", name: "Upper cabinet 1", surfaceType: "Upper cabinet", points: [{ x: 0.2, y: 0.1 }, { x: 0.8, y: 0.1 }, { x: 0.8, y: 0.3 }, { x: 0.2, y: 0.3 }], suggestedProductIds: [walnut.id], pickProductId: walnut.id }],
}

function backend({ cart: startCart = [] as Cart["lines"], current = order(), scenes = [kitchen] } = {}) {
  const calls: string[] = []
  let lines = startCart
  let placed = current
  let designed = room()
  const cart = (): Cart => ({ lines, designCount: lines.length, itemCount: lines.reduce((sum, line) => sum + line.quantity, 0) })
  server.use(
    http.get(`${api}/api/auth/me`, () => HttpResponse.json(customerUser)),
    http.get(`${api}/api/store/categories`, () => HttpResponse.json([category])),
    http.get(`${api}/api/store/brands`, () => HttpResponse.json([brand])),
    http.get(`${api}/api/store/catalogues`, () => HttpResponse.json([])),
    http.get(`${api}/api/store/banners`, () => HttpResponse.json([])),
    http.get(`${api}/api/store/scenes`, () => HttpResponse.json(scenes)),
    http.get(`${api}/api/store/offers`, () => HttpResponse.json([])),
    http.get(`${api}/api/store/products/filters`, () => HttpResponse.json({ groups: ["Woodgrain"], finishes: ["Matt", "Gloss"] })),
    http.get(`${api}/api/store/products`, ({ request }) => { calls.push(`products ${new URL(request.url).search}`); return HttpResponse.json(paged([product])) }),
    http.get(`${api}/api/store/products/:id`, ({ params }) => HttpResponse.json({ product: params.id === walnut.id ? walnut : product, description: "A warm oak woodgrain.", catalogue: null, related: [] })),
    http.get(`${api}/api/customer/design-requests`, () => HttpResponse.json([designed])),
    http.put(`${api}/api/customer/design-requests/:id/looks`, async ({ request }) => {
      const { looks } = await request.json() as { looks: DesignLook[] }
      calls.push(`looks ${JSON.stringify(looks.map(look => ({ name: look.name, assignments: look.assignments })))}`)
      designed = { ...designed, looks }
      return HttpResponse.json(designed)
    }),
    http.post(`${api}/api/customer/auth/code`, async ({ request }) => {
      const { mobile } = await request.json() as { mobile: string }
      calls.push(`code ${mobile}`)
      return HttpResponse.json({ mobile, expiresAtUtc: "2099-01-01T00:00:00Z", resendAfterSeconds: 30 })
    }),
    http.post(`${api}/api/customer/auth/verify`, async ({ request }) => {
      calls.push(`verify ${JSON.stringify(await request.json())}`)
      return HttpResponse.json({ ...fixtures.tokens(), isNewCustomer: false, profileComplete: true, termsVersion: "2026-01" })
    }),
    http.get(`${api}/api/customer/profile`, () => HttpResponse.json(profile())),
    http.put(`${api}/api/customer/profile`, async ({ request }) => { calls.push(`profile ${JSON.stringify(await request.json())}`); return HttpResponse.json(profile()) }),
    http.post(`${api}/api/customer/addresses`, async ({ request }) => { calls.push(`address ${JSON.stringify(await request.json())}`); return HttpResponse.json(profile()) }),
    http.get(`${api}/api/customer/wishlist`, () => HttpResponse.json([])),
    http.get(`${api}/api/customer/cart`, () => HttpResponse.json(cart())),
    http.put(`${api}/api/customer/cart/:id`, async ({ request }) => {
      const body = await request.json() as { quantity: number; finish: string | null }
      calls.push(`cart ${JSON.stringify(body)}`)
      lines = [{ productId: product.id, name: product.name, designCode: product.designCode, brandName: "Alpha Gloss", thumbnailUrl: product.thumbnailUrl, finishes: product.finishes, finish: body.finish, quantity: body.quantity, isAvailable: true }]
      return HttpResponse.json(cart())
    }),
    http.post(`${api}/api/customer/checkout`, async ({ request }) => {
      calls.push(`checkout ${JSON.stringify(await request.json())}`)
      lines = []
      return HttpResponse.json([placed])
    }),
    http.get(`${api}/api/customer/orders`, () => HttpResponse.json(paged([placed]))),
    http.get(`${api}/api/customer/orders/:id`, () => HttpResponse.json(placed)),
    http.get(`${api}/api/customer/orders/:id/payment`, ({ request }) => {
      const code = new URL(request.url).searchParams.get("promoCode")
      if (code && code !== "OAK10") return HttpResponse.json({ title: "Invalid", status: 400, errors: { promoCode: ["This code isn't valid for this order."] } }, { status: 400 })
      return HttpResponse.json({ orderId: placed.id, confirmedQuantity: 3, deliveryDays: 5, total: 9000, promoCode: code, discount: code ? 900 : 0, payable: code ? 8100 : 9000, currency: "INR", offers: [] })
    }),
    http.post(`${api}/api/customer/orders/:id/payment`, async ({ request }) => {
      calls.push(`pay ${JSON.stringify(await request.json())}`)
      return HttpResponse.json({ paymentId: id(50), code: "PAY-0001", gateway: "Fake", gatewayOrderId: "fake_order_1", amount: 8100, currency: "INR", checkoutData: { orderId: "fake_order_1" }, expiresAtUtc: null })
    }),
    http.get(`${api}/api/customer/invoices/preferences`, () => HttpResponse.json({ stateCode: null, companyName: null, gstin: null, billingAddress: null })),
    http.get(`${api}/api/customer/invoices`, () => HttpResponse.json(paged(placed.amountPaid === null ? [] : [{
      id: id(80), number: "DKV/26-27/000001", invoiceDate: "2026-10-02", kind: "Business", purpose: "order", relatedId: placed.id, reference: placed.code,
      paymentCode: "PAY-0001", buyerName: "Asha Patel", buyerCompany: "Patel Interiors LLP", buyerGstin: "24AAMFI3667H1Z5", placeOfSupply: "24",
      placeOfSupplyName: "Gujarat", taxableValue: 6864.41, cgst: 617.8, sgst: 617.79, igst: 0, total: 8100, currency: "INR", issuedAtUtc: "2026-10-02T09:01:00Z",
    }]))),
    http.get(`${api}/api/customer/invoices/:id/pdf`, ({ params }) => {
      calls.push(`invoice-pdf ${String(params.id)}`)
      return new HttpResponse("%PDF-1.4", { headers: { "Content-Type": "application/pdf" } })
    }),
    http.post(`${api}/api/customer/payments/:id/verify`, async ({ request }) => {
      const body = await request.json() as { gatewayOrderId: string; gatewayPaymentId: string; signature: string }
      const expected = await hmac("dev-only-fake-gateway-secret", `${body.gatewayOrderId}|${body.gatewayPaymentId}`)
      calls.push(`verify-payment ${body.gatewayOrderId} ${body.signature === expected ? "signed" : "bad signature"}`)
      placed = { ...placed, status: "PaymentDone", awaiting: "None", amountPaid: 8100, promoCode: "OAK10" }
      return HttpResponse.json({ id: id(50), code: "PAY-0001", purpose: "Order", relatedId: placed.id, reference: placed.code, amount: 8100, currency: "INR", status: "Paid", gateway: "Fake", method: "Upi", failureReason: null, createdAtUtc: "2026-10-02T09:00:00Z", paidAtUtc: "2026-10-02T09:01:00Z" })
    }),
    http.post(`${api}/api/customer/enquiries`, async ({ request }) => {
      calls.push(`enquiry ${JSON.stringify(await request.json())}`)
      return HttpResponse.json({ id: id(60), code: "ENQ-0007", client: { id: id(70), code: null, name: "Alpha" }, subject: product.name, question: "Is it available in 1 mm?", customerName: "Asha Patel", customerMobile: null, productId: product.id, productName: product.name, status: "AwaitingClient", answer: null, raisedAtUtc: "2026-10-02T09:00:00Z", answeredAtUtc: null })
    }),
    http.get(`${api}/api/me/notifications`, () => HttpResponse.json(paged([]))),
  )
  return calls
}

function open(hash: string, signedIn = false) {
  history.replaceState(null, "", `/${hash}`)
  return renderInApp(<ThemeProvider storageKey="dk2-theme-test" defaultTheme="light"><App /></ThemeProvider>, signedIn ? { accessToken: fixtures.tokens().accessToken } : {})
}

describe("Customer storefront", () => {
  it("lets a guest browse from a category to a design", async () => {
    const calls = backend()
    const { user } = open("#categories")

    await user.click(await screen.findByRole("link", { name: /Laminates/ }))
    await user.click(await screen.findByRole("link", { name: /Alpha Gloss/ }))
    expect(await screen.findByText("1 product")).toHaveAttribute("role", "status")
    expect(calls.some(call => call.includes(`brandId=${brand.id}`) && call.includes(`categoryId=${category.id}`))).toBe(true)

    await user.click(screen.getAllByRole("link", { name: "Woodgrain Oak" })[0]!)
    expect(await screen.findByRole("heading", { level: 1, name: "Woodgrain Oak" })).toBeInTheDocument()
    expect(screen.getByText("A warm oak woodgrain.")).toBeInTheDocument()
    expect(screen.getByText("8 x 4 ft")).toBeInTheDocument()
  })

  it("searches designs as the customer types, back to page 1, without a history entry per search", async () => {
    const calls = backend()
    server.use(http.get(`${api}/api/store/products`, ({ request }) => {
      const query = new URL(request.url).searchParams
      calls.push(`products ${query}`)
      const search = query.get("search")
      const page = Number(query.get("pageNumber") ?? 1)
      return HttpResponse.json(search
        ? { items: [walnut], totalCount: 1, pageNumber: 1, pageSize: 24, totalPages: 1 }
        : { items: [product], totalCount: 60, pageNumber: page, pageSize: 24, totalPages: 3 })
    }))
    const { user } = open("#designs?page=2")

    const pages = (await screen.findByRole("navigation", { name: "Listing pagination" })).closest(".record-pagination") as HTMLElement
    expect(pages).toHaveTextContent("13–24 of 60")
    expect(within(pages).getByRole("link", { name: "Listing page 2" })).toHaveAttribute("aria-current", "page")
    expect(within(pages).getByRole("link", { name: "Listing page 5" })).toBeInTheDocument()
    expect(within(pages).getByLabelText("Listing per page")).toHaveValue("12")
    const historyLength = history.length

    const box = screen.getByRole("searchbox", { name: /Search designs/ })
    await user.type(box, "walnut")
    await waitFor(() => expect(location.hash).toBe("#designs?q=walnut"))
    expect(await screen.findByText("1 design found")).toBeInTheDocument()
    expect(calls.filter(call => call.includes("search="))).toEqual(["products pageSize=12&search=walnut&pageNumber=1"])
    expect(history.length).toBe(historyLength)
    // The box keeps focus and the text while the results change.
    expect(box).toHaveFocus()
    expect(box).toHaveValue("walnut")
    // One result fits on one page: no paging controls at all.
    expect(screen.queryByRole("navigation", { name: "Listing pagination" })).not.toBeInTheDocument()
  })

  it("labels the thumbnails and marks the full sheet one only when a full sheet picture exists", async () => {
    backend()
    server.use(http.get(`${api}/api/store/products/:id`, ({ params }) => HttpResponse.json({ product: params.id === walnut.id ? { ...walnut, fullSheetUrl: `${api}/api/files/public/walnut-sheet.jpg` } : product, description: "x", catalogue: null, related: [] })))
    const withSheet = open(`#product/${walnut.id}`)
    expect(await screen.findByText("Full sheet")).toBeInTheDocument()
    expect(screen.getByText("Close-up")).toBeInTheDocument()
    await withSheet.user.click(screen.getByRole("button", { name: "Open full sheet picture" }))
    expect(await screen.findByRole("dialog")).toBeInTheDocument()
  })

  it("shows no close-up when no thumbnail was uploaded (the API then returns the main image)", async () => {
    backend()
    server.use(http.get(`${api}/api/store/products/:id`, () => HttpResponse.json({ product: { ...product, thumbnailUrl: product.imageUrl }, description: "x", catalogue: null, related: [] })))
    open(`#product/${product.id}`)
    expect(await screen.findByRole("button", { name: "Full sheet view" })).toBeInTheDocument()
    expect(screen.queryByText("Close-up")).not.toBeInTheDocument()
  })

  it("the Back arrow on Account details always leads to My space, not to the previous page", async () => {
    backend()
    const view = open("#home")
    await screen.findAllByRole("link", { name: /Explore Products/ })
    window.location.hash = "account-details"
    await view.user.click(await screen.findByRole("link", { name: "Back" }))
    expect(window.location.hash).toBe("#account")
  })

  it("Account details carries the Account & support card, signed in or not, and Rate your experience opens from it", async () => {
    backend()
    const view = open("#account-details", true)
    expect(await screen.findByRole("heading", { name: "Account & support" })).toBeInTheDocument()
    expect(document.querySelector(".space-support-links a[href=\"#recent\"]")).not.toBeNull()
    await view.user.click(screen.getByRole("button", { name: /Rate your experience/ }))
    expect(await screen.findByRole("dialog")).toBeInTheDocument()
  })

  it("Account details shows the Account & support card to a guest too", async () => {
    backend()
    open("#account-details")
    expect(await screen.findByRole("heading", { name: "Account & support" })).toBeInTheDocument()
    expect(document.querySelector(".space-support-links a[href=\"#recent\"]")).not.toBeNull()
    expect(screen.getByRole("button", { name: /Rate your experience/ })).toBeInTheDocument()
  })

  it("shows the spinner only on the address being removed", async () => {
    backend()
    const second = { ...address, id: id(21), label: "Office", isDefault: false }
    const third = { ...address, id: id(22), label: "Studio", isDefault: false }
    server.use(
      http.get(`${api}/api/customer/profile`, () => HttpResponse.json(profile({ addresses: [address, second, third] }))),
      http.delete(`${api}/api/customer/addresses/:id`, async () => { await delay(400); return HttpResponse.json(profile({ addresses: [address, second, third] })) }),
    )
    const view = open("#account-details", true)
    const buttons = await screen.findAllByRole("button", { name: "Remove" })
    expect(buttons).toHaveLength(3)
    await view.user.click(buttons[1]!)
    await waitFor(() => expect(buttons[1]).toHaveAttribute("aria-busy", "true"))
    expect(buttons[0]).not.toHaveAttribute("aria-busy", "true")
    expect(buttons[2]).not.toHaveAttribute("aria-busy", "true")
  })

  describe("notifications page", () => {
    const notice = (n: number, read = false) => ({ id: id(80 + n), kind: "x", kindLabel: "Update", recipient: "Customer", recipientName: null, subject: `Update ${n}`, relatedType: null, relatedId: null,
      clientId: null, text: `Text ${n}`, delivery: "Logged", deliveryState: "None", loggedBy: null, createdAtUtc: "2026-12-15T10:00:00Z", acknowledgedAtUtc: read ? "2026-12-16T10:00:00Z" : null })
    function withNotices() {
      const read = new Set<string>()
      const all = [notice(1), notice(2), notice(3)]
      const state = () => all.map(item => ({ ...item, acknowledgedAtUtc: read.has(item.id) ? "2026-12-16T10:00:00Z" : null }))
      server.use(
        http.get(`${api}/api/me/notifications`, ({ request }) => {
          const unreadOnly = new URL(request.url).searchParams.get("pendingOnly") === "true"
          return HttpResponse.json(paged(unreadOnly ? state().filter(item => !item.acknowledgedAtUtc) : state()))
        }),
        http.post(`${api}/api/me/notifications/:id/acknowledge`, async ({ params }) => { await delay(300); read.add(String(params.id)); return HttpResponse.json(state().find(item => item.id === params.id)) }),
      )
      return read
    }

    it("shows the spinner only on the notice being marked as read", async () => {
      backend(); withNotices()
      const view = open("#notifications", true)
      const buttons = await screen.findAllByRole("button", { name: "Mark as read" })
      expect(buttons).toHaveLength(3)
      await view.user.click(buttons[0]!)
      await waitFor(() => expect(buttons[0]).toHaveAttribute("aria-busy", "true"))
      expect(buttons[1]).not.toHaveAttribute("aria-busy", "true")
      expect(buttons[2]).not.toHaveAttribute("aria-busy", "true")
    })

    it("marks every unread notification as read with one button", async () => {
      backend(); const read = withNotices()
      const view = open("#notifications", true)
      await view.user.click(await screen.findByRole("button", { name: /Mark all as read/ }))
      await waitFor(() => expect(read.size).toBe(3))
      expect(await screen.findByText("3 notifications marked as read.")).toBeInTheDocument()
      await waitFor(() => expect(screen.queryByRole("button", { name: /Mark all as read/ })).not.toBeInTheDocument())
    })

    it("scrolls back to the top when the Notifications bell is used while already on the page", async () => {
      backend(); withNotices()
      const scroll = vi.fn(); window.scrollTo = scroll as unknown as typeof window.scrollTo
      const view = open("#notifications", true)
      await screen.findAllByRole("button", { name: "Mark as read" })
      await view.user.click(screen.getByRole("link", { name: "Notifications" }))
      expect(scroll).toHaveBeenCalledWith({ top: 0, behavior: "smooth" })
    })
  })

  it("shows no full sheet label when the product has no full sheet picture", async () => {
    backend()
    open(`#product/${product.id}`)
    expect(await screen.findByText("Close-up")).toBeInTheDocument()
    expect(screen.queryByText("Full sheet")).not.toBeInTheDocument()
  })

  it("takes a sign-in code of 6 digits only", async () => {
    backend()
    const { user } = open(`#product/${product.id}`)
    await user.click(await screen.findByRole("button", { name: /Add to cart/ }))
    const sheet = await screen.findByRole("dialog", { name: "Register or sign in" })
    await user.type(within(sheet).getByLabelText("Mobile number"), "98200 11001")
    await user.click(within(sheet).getByRole("button", { name: /^Send code/ }))
    const code = await screen.findByLabelText("Code")
    expect(code).toHaveAttribute("maxlength", "6")
    expect(code).toHaveAttribute("data-digits", "otp")
    await user.type(code, "12345")
    await user.click(screen.getByRole("button", { name: /^Continue/ }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Enter the 6-digit code from the message.")
  })

  it("asks a guest to sign in with a mobile code, then adds the design to the cart", async () => {
    const calls = backend()
    const { user } = open(`#product/${product.id}`)

    await user.selectOptions(await screen.findByLabelText("Texture and finish"), "Gloss")
    await user.click(screen.getByRole("button", { name: "Increase quantity" }))
    await user.click(screen.getByRole("button", { name: /Add to cart/ }))

    const sheet = await screen.findByRole("dialog", { name: "Register or sign in" })
    server.use(http.post(`${api}/api/customer/auth/verify`, async ({ request }) => {
      calls.push(`verify ${JSON.stringify(await request.json())}`)
      return HttpResponse.json({ ...fixtures.tokens(), isNewCustomer: true, profileComplete: false, termsVersion: "2026-01" })
    }))
    await user.click(within(sheet).getByRole("tab", { name: "Register" }))
    await user.type(within(sheet).getByLabelText("Mobile number"), "98200 11001")
    await user.clear(within(sheet).getByLabelText("Address pincode"))
    await user.type(within(sheet).getByLabelText("Address pincode"), "380009")
    await user.type(within(sheet).getByLabelText("Name"), "Asha Patel")
    await user.type(within(sheet).getByLabelText("Address (optional)"), "12 MG Road, Ahmedabad")
    await user.click(within(sheet).getByRole("button", { name: /^Register/ }))
    expect(await within(sheet).findByRole("alert")).toHaveTextContent("Accept the terms")
    await user.click(within(sheet).getByRole("checkbox", { name: /terms/ }))
    await user.click(within(sheet).getByRole("button", { name: /^Register/ }))
    await user.type(await screen.findByLabelText("Code"), "123456")
    await user.click(screen.getByRole("button", { name: /^Continue/ }))

    await waitFor(() => expect(calls).toContain(`cart ${JSON.stringify({ quantity: 2, finish: "Gloss" })}`))
    expect(calls).toContain("code +919820011001")
    expect(calls).toContain(`verify ${JSON.stringify({ mobile: "+919820011001", code: "123456", acceptTerms: true })}`)
    expect(calls).toContain(`profile ${JSON.stringify({ name: "Asha Patel", email: null })}`)
    expect(calls).toContain(`address ${JSON.stringify({ label: null, recipientName: "Asha Patel", recipientMobile: "9820011001", line: "12 MG Road, Ahmedabad", city: null, state: null, pincode: "380009", isDefault: true })}`)
    expect(await screen.findByLabelText("Cart with 2 items")).toBeInTheDocument()
  })

  async function openSignIn(calls: string[]) {
    const { user } = open(`#product/${product.id}`)
    await user.click(await screen.findByRole("button", { name: /Add to cart/ }))
    const sheet = await screen.findByRole("dialog", { name: "Register or sign in" })
    return { user, sheet, calls }
  }

  it("signs a registered customer in with the mobile number and code only, keeping the saved details", async () => {
    const calls = backend()
    const { user, sheet } = await openSignIn(calls)
    await user.type(within(sheet).getByLabelText("Mobile number"), "98200 11001")
    await user.click(within(sheet).getByRole("button", { name: /^Send code/ }))
    await user.type(await screen.findByLabelText("Code"), "123456")
    await user.click(screen.getByRole("button", { name: /^Continue/ }))
    await waitFor(() => expect(calls).toContain(`verify ${JSON.stringify({ mobile: "+919820011001", code: "123456", acceptTerms: false })}`))
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    expect(calls.filter(call => call.startsWith("profile ") || call.startsWith("address "))).toEqual([])
  })

  it("registering with a number that is already registered signs in and saves nothing", async () => {
    const calls = backend()
    const { user, sheet } = await openSignIn(calls)
    await user.click(within(sheet).getByRole("tab", { name: "Register" }))
    await user.type(within(sheet).getByLabelText("Mobile number"), "98200 11001")
    await user.clear(within(sheet).getByLabelText("Address pincode"))
    await user.type(within(sheet).getByLabelText("Address pincode"), "110001")
    await user.type(within(sheet).getByLabelText("Name"), "Someone Else")
    await user.type(within(sheet).getByLabelText("Address (optional)"), "Another road")
    await user.click(within(sheet).getByRole("checkbox", { name: /terms/ }))
    await user.click(within(sheet).getByRole("button", { name: /^Register/ }))
    await user.type(await screen.findByLabelText("Code"), "123456")
    await user.click(screen.getByRole("button", { name: /^Continue/ }))
    expect(await screen.findByText(/already registered, so you are signed in/)).toBeInTheDocument()
    expect(calls.filter(call => call.startsWith("profile ") || call.startsWith("address "))).toEqual([])
  })

  it("Sign in with a number that is not registered shows an error and sends no code", async () => {
    const calls = backend()
    server.use(http.post(`${api}/api/customer/auth/code`, async ({ request }) => {
      calls.push(`code ${JSON.stringify(await request.json())}`)
      return HttpResponse.json({ title: "Bad Request", status: 400, detail: "This mobile number is not registered. Please register first.", errorCode: "customers.not_registered" }, { status: 400, headers: { "content-type": "application/problem+json" } })
    }))
    const { user, sheet } = await openSignIn(calls)
    await user.type(within(sheet).getByLabelText("Mobile number"), "98200 11002")
    await user.click(within(sheet).getByRole("button", { name: /^Send code/ }))
    expect(await within(sheet).findByRole("alert")).toHaveTextContent("not registered")
    expect(calls).toContain(`code ${JSON.stringify({ mobile: "+919820011002", signInOnly: true })}`)
    expect(calls.filter(call => call.startsWith("verify ") || call.startsWith("profile ") || call.startsWith("address "))).toEqual([])
    await user.click(within(sheet).getByRole("link", { name: "Register" }))
    expect(within(sheet).getByRole("tab", { name: "Register" })).toHaveAttribute("aria-selected", "true")
  })

  it("places the cart as an order to the saved address", async () => {
    const calls = backend({ cart: [{ productId: product.id, name: product.name, designCode: product.designCode, brandName: "Alpha Gloss", thumbnailUrl: product.thumbnailUrl, finishes: ["Matt"], finish: "Matt", quantity: 3, isAvailable: true }] })
    const { user } = open("#checkout", true)

    expect(await screen.findByRole("radio", { name: /Home/ })).toBeChecked()
    await user.click(screen.getByRole("button", { name: /Place order request/ }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Accept the terms and conditions")

    await user.click(screen.getByRole("checkbox", { name: /terms and conditions/ }))
    await user.click(screen.getByRole("button", { name: /Place order request/ }))
    await waitFor(() => expect(calls).toContain(`checkout ${JSON.stringify({ addressId: address.id, address: null, acceptTerms: true })}`))
    expect(await screen.findByRole("heading", { level: 1, name: "Waiting for dealer confirmation" })).toBeInTheDocument()
  })

  it("closes the account menu on a click outside it, and signs out to the home page", async () => {
    backend()
    server.use(http.post(`${api}/api/auth/logout`, () => new HttpResponse(null, { status: 204 })))
    const { user } = open("#orders", true)
    const menu = (await screen.findByLabelText("Account menu")).closest("details")!
    await user.click(screen.getByLabelText("Account menu"))
    expect(menu).toHaveAttribute("open")
    await user.click(document.body)
    expect(menu).not.toHaveAttribute("open")

    await user.click(screen.getByLabelText("Account menu"))
    await user.click(await screen.findByRole("button", { name: "Sign out" }))
    await waitFor(() => expect(location.hash).toBe("#home"))
    expect(await screen.findByText("Signed out.")).toBeInTheDocument()
  })

  it("offers to register on the first home visit of a session, and Continue as Guest closes it", async () => {
    backend()
    sessionStorage.removeItem("dk2-welcome-seen")
    const { user } = open("#home")
    const sheet = await screen.findByRole("dialog", { name: "Register or sign in" })
    // Sign in is the tab it opens on: only the mobile number, no name or pincode to overwrite.
    expect(within(sheet).getByRole("tab", { name: "Sign in" })).toHaveAttribute("aria-selected", "true")
    expect(within(sheet).getByLabelText("Mobile number")).toBeInTheDocument()
    expect(within(sheet).queryByLabelText("Address pincode")).not.toBeInTheDocument()
    await user.click(within(sheet).getByRole("button", { name: "Continue as Guest" }))
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    expect(sessionStorage.getItem("dk2-welcome-seen")).toBe("1")
  })

  it("shows the 404 page for an address that isn't a page", async () => {
    backend()
    open("#no-such-page")
    const frame = await screen.findByTitle("This page has moved out.")
    expect(frame.getAttribute("src")).toContain("/errors/404-")
    expect(frame.getAttribute("src")).toContain("label=Back+to+Homepage")
    expect(screen.getByRole("link", { name: "Browse Catalogues" })).toHaveAttribute("href", "#catalogues")
  })

  it("opens the approved design's older addresses: studio is Home, explore is Explore Products", async () => {
    backend()
    const first = open("#studio")
    expect(await screen.findByRole("heading", { level: 1, name: /Find the finish|Thoughtful/ })).toBeInTheDocument()
    first.unmount()
    open("#explore")
    expect(await screen.findByRole("heading", { name: "Explore Products" })).toBeInTheDocument()
  })

  it("shows each catalogue's first page as its cover, and the book icon when the PDF can't be read", async () => {
    backend()
    const catalogue = (n: number, file: string) => ({ id: id(60 + n), name: `Range ${n}`, brand: { id: id(2), name: "Alpha Gloss" }, categoryId: id(1), downloadUrl: `${api}/api/files/public/${file}`, sizeBytes: 2_097_152 })
    server.use(http.get(`${api}/api/store/catalogues`, () => HttpResponse.json([catalogue(1, "good.pdf"), catalogue(2, "broken.pdf")])))
    open("#catalogues")
    const good = await screen.findByRole("link", { name: "Open Alpha Gloss Range 1 catalogue" })
    expect(await within(good).findByRole("img", { name: "Alpha Gloss Range 1 catalogue cover" })).toHaveAttribute("src", "data:image/jpeg;base64,AAAA")
    const broken = screen.getByRole("link", { name: "Open Alpha Gloss Range 2 catalogue" })
    await waitFor(() => expect(within(broken).getByText("Alpha Gloss")).toBeInTheDocument())
    expect(within(broken).queryByRole("img", { name: /cover/ })).not.toBeInTheDocument()
  })

  it("lets the customer pay again after a wrong promo code is cleared", async () => {
    backend({ current: order({ status: "Confirmed", awaiting: "Customer", confirmedQuantity: 3, deliveryDays: 5, total: 9000 }) })
    const { user } = open(`#order/${id(40)}`, true)
    const pay = await screen.findByRole("button", { name: /Pay ₹9,000 online/ })

    await user.type(screen.getByLabelText("Promo code"), "abc1")
    await user.click(screen.getByRole("button", { name: "Apply" }))
    expect(await screen.findByText("This code isn't valid for this order.")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /Pay ₹9,000 online/ })).toBeDisabled()

    // Emptying the box alone is enough: the error goes and Pay works again.
    await user.clear(screen.getByLabelText("Promo code"))
    await waitFor(() => expect(screen.queryByText("This code isn't valid for this order.")).not.toBeInTheDocument())
    expect(screen.getByRole("button", { name: /Pay ₹9,000 online/ })).toBeEnabled()
    expect(pay).toBeDefined()
  })

  it("keeps an order whose confirmation ran out in the list and says it is waiting for the dealer again", async () => {
    backend({ current: order({ status: "Placed", awaiting: "Dealer", needsReconfirmation: true }) })
    const { user } = open(`#order/${id(40)}`, true)
    expect(await screen.findByRole("heading", { level: 1, name: "Waiting for fresh confirmation" })).toBeInTheDocument()
    expect(screen.getByText(/must confirm the stock again/)).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /Pay .* online/ })).not.toBeInTheDocument()
    expect(user).toBeDefined()
  })

  it("tells the customer how long the confirmed stock is kept", async () => {
    backend({ current: order({ status: "Confirmed", awaiting: "Customer", confirmedQuantity: 3, deliveryDays: 5, total: 9000, confirmationExpiresAtUtc: "2026-10-08T09:00:00Z" }) })
    open(`#order/${id(40)}`, true)
    expect(await screen.findByText(/kept for you until/)).toBeInTheDocument()
  })

  it("shows the design's offers as cards that apply and remove the code", async () => {
    backend({ current: order({ status: "Confirmed", awaiting: "Customer", confirmedQuantity: 3, deliveryDays: 5, total: 9000 }) })
    server.use(http.get(`${api}/api/customer/orders/:id/payment`, ({ request }) => {
      const code = new URL(request.url).searchParams.get("promoCode")
      return HttpResponse.json({
        orderId: id(40), confirmedQuantity: 3, deliveryDays: 5, total: 9000, promoCode: code, discount: code ? 900 : 0, payable: code ? 8100 : 9000, currency: "INR",
        offers: [{ code: "OAK10", discountType: "Percentage", discountValue: 10, condition: "Orders above ₹2,000", validTill: "2026-12-31" }],
      })
    }))
    const { user } = open(`#order/${id(40)}`, true)

    const offer = await screen.findByRole("button", { name: /OAK10/ })
    expect(offer).toHaveTextContent("10% off")
    expect(offer).toHaveAttribute("aria-pressed", "false")
    await user.click(offer)
    expect(await screen.findByRole("button", { name: /Pay ₹8,100 online/ })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /OAK10/ })).toHaveAttribute("aria-pressed", "true")
    await user.click(screen.getByRole("button", { name: /OAK10/ }))
    expect(await screen.findByRole("button", { name: /Pay ₹9,000 online/ })).toBeInTheDocument()
    expect(screen.getByLabelText("Promo code")).toHaveValue("")
  })

  it("pays a confirmed order with a promo code", async () => {
    const calls = backend({ current: order({ status: "Confirmed", awaiting: "Customer", confirmedQuantity: 3, deliveryDays: 5, total: 9000 }) })
    const { user } = open(`#order/${id(40)}`, true)

    expect(await screen.findByRole("button", { name: /Pay ₹9,000 online/ })).toBeInTheDocument()
    await user.type(screen.getByLabelText("Promo code"), "WRONG")
    await user.click(screen.getByRole("button", { name: "Apply" }))
    expect(await screen.findByText("This code isn't valid for this order.")).toBeInTheDocument()

    await user.clear(screen.getByLabelText("Promo code"))
    await user.type(screen.getByLabelText("Promo code"), "oak10")
    await user.click(screen.getByRole("button", { name: "Apply" }))
    await user.click(await screen.findByRole("button", { name: /Pay ₹8,100 online/ }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Accept the confirmed quantity")

    await user.click(screen.getByRole("checkbox", { name: /confirmed quantity/ }))

    // The state comes from the delivery pincode (380009, Gujarat); a GST invoice needs a valid GSTIN.
    expect(screen.getByLabelText("Your state (place of supply)")).toHaveValue("24")
    await user.click(screen.getByRole("checkbox", { name: "I need a GST invoice for my business" }))
    await user.type(screen.getByLabelText("Registered business name"), "Patel Interiors LLP")
    await user.type(screen.getByLabelText("GSTIN"), "24aamfi3667h1z4")
    await user.type(screen.getByLabelText("Billing address"), "4 CG Road, Ahmedabad 380009")
    await user.click(screen.getByRole("button", { name: /Pay ₹8,100 online/ }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Enter a valid 15-character GSTIN")
    await user.clear(screen.getByLabelText("GSTIN"))
    await user.type(screen.getByLabelText("GSTIN"), "24AAMFI3667H1Z5")

    await user.click(screen.getByRole("button", { name: /Pay ₹8,100 online/ }))
    await waitFor(() => expect(calls).toContain("verify-payment fake_order_1 signed"))
    expect(calls).toContain(`pay ${JSON.stringify({ promoCode: "OAK10", acceptTerms: true, invoice: {
      stateCode: "24", companyName: "Patel Interiors LLP", gstin: "24AAMFI3667H1Z5", billingAddress: "4 CG Road, Ahmedabad 380009" } })}`)
    expect(await screen.findByRole("heading", { level: 1, name: "Payment done" })).toBeInTheDocument()

    // The tax invoice opens in the app's PDF viewer.
    await user.click(await screen.findByRole("button", { name: "Tax invoice DKV/26-27/000001" }))
    const viewer = await screen.findByRole("dialog", { name: "Tax invoice DKV/26-27/000001" })
    expect(calls).toContain(`invoice-pdf ${id(80)}`)
    expect(await within(viewer).findByText("Pages of Tax invoice DKV/26-27/000001")).toBeInTheDocument()
    expect(within(viewer).getByRole("link", { name: "Download PDF" })).toHaveAttribute("download", "DKV-26-27-000001.pdf")
  })

  it("sends a question about a design", async () => {
    const calls = backend()
    const { user } = open(`#product/${product.id}`, true)

    await user.click(await screen.findByRole("button", { name: /Ask about this product/ }))
    const sheet = await screen.findByRole("dialog", { name: "Enquire about Woodgrain Oak" })
    await user.type(within(sheet).getByLabelText("Your question"), "Short")
    await user.click(within(sheet).getByRole("button", { name: /Send enquiry/ }))
    expect(within(sheet).getByRole("alert")).toHaveTextContent("at least 10 characters")

    await user.type(within(sheet).getByLabelText("Your question"), " question: is it available in 1 mm?")
    await user.click(within(sheet).getByRole("checkbox", { name: /contacted/ }))
    await user.click(within(sheet).getByRole("button", { name: /Send enquiry/ }))
    await waitFor(() => expect(calls).toContain(`enquiry ${JSON.stringify({ productId: product.id, question: "Short question: is it available in 1 mm?", contactConsent: true })}`))
    expect(await screen.findByText(/Enquiry ENQ-0007 sent/)).toBeInTheDocument()
  })

  it("keeps an enquiry to 2000 characters and says so", async () => {
    const calls = backend()
    const { user } = open(`#product/${product.id}`, true)

    await user.click(await screen.findByRole("button", { name: /Ask about this product/ }))
    const sheet = await screen.findByRole("dialog", { name: "Enquire about Woodgrain Oak" })
    const box = within(sheet).getByLabelText("Your question") as HTMLTextAreaElement
    fireEvent.change(box, { target: { value: "a".repeat(2001) } })
    expect(box.value).toHaveLength(2000)
    expect(within(sheet).getByText(/Trimmed to the 2000-character limit/)).toBeInTheDocument()
    expect(within(sheet).getByText(/2000 \/ 2000/)).toBeInTheDocument()
    await user.click(within(sheet).getByRole("checkbox", { name: /contacted/ }))
    await user.click(within(sheet).getByRole("button", { name: /Send enquiry/ }))
    await waitFor(() => expect(calls).toContain(`enquiry ${JSON.stringify({ productId: product.id, question: "a".repeat(2000), contactConsent: true })}`))
  })

  it("shows the designer's published room to a guest first, with the pick painted, suggested and all designs", async () => {
    backend()
    const { user } = open("#visualizer")

    // Published rooms come first, in their room type, before the built-in sample rooms.
    expect(await screen.findByAltText("Walnut Gloss on Upper cabinet 1")).toBeInTheDocument()
    expect(screen.getByAltText("Forest green kitchen · Illustrative interior")).toBeInTheDocument()
    const rail = screen.getByRole("navigation", { name: "Room types" })
    expect(within(rail).getAllByRole("button")[0]).toHaveTextContent("Kitchen")
    expect(within(screen.getByLabelText("Kitchen images")).getAllByRole("button")[0]).toHaveTextContent("Forest green kitchen")

    // The customer chooses: the designer's suggestions, or every design.
    expect(screen.getByRole("button", { name: "Suggested" })).toHaveAttribute("aria-pressed", "true")
    expect(screen.getByRole("button", { name: "Apply Walnut Gloss to Upper cabinet 1" })).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "All" }))
    await user.click(await screen.findByRole("button", { name: "Apply Woodgrain Oak to Upper cabinet 1" }))
    expect(await screen.findByAltText("Woodgrain Oak on Upper cabinet 1")).toBeInTheDocument()
  })

  it("opens the built-in sample rooms when no room is published", async () => {
    backend({ scenes: [] })
    open("#visualizer")
    expect(await screen.findByRole("navigation", { name: "Room types" })).toBeInTheDocument()
    expect(screen.queryByText("Forest green kitchen")).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Suggested" })).not.toBeInTheDocument()
  })

  it("sizes the room photo once the rooms have loaded (a slow scene list left the stage empty)", async () => {
    backend({ scenes: [] })
    server.use(http.get(`${api}/api/store/scenes`, async () => { await delay(100); return HttpResponse.json([]) }))
    open("#visualizer")
    expect(await screen.findByRole("status", { name: "Loading the rooms" })).toBeInTheDocument()
    await screen.findByRole("navigation", { name: "Room types" })
    const scene = document.querySelector<HTMLElement>(".studio-scene")!
    expect(scene.style.width).not.toBe("")
    expect(scene.style.height).not.toBe("")
  })

  it("opens the customer's own room with the designer's pick, and saves a version to the account", async () => {
    const calls = backend()
    const { user } = open(`#visualizer?design=${id(80)}`, true)

    expect(await screen.findByAltText("Woodgrain Oak on Feature wall")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Suggested" })).toHaveAttribute("aria-pressed", "true")
    await user.click(screen.getByRole("button", { name: "Apply Walnut Gloss to Feature wall" }))
    expect(await screen.findByAltText("Walnut Gloss on Feature wall")).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Save room" }))
    await waitFor(() => expect(calls).toContain(`looks ${JSON.stringify([{ name: "Version 1", assignments: { wall: id(11) } }])}`))
    expect(await screen.findByText("Version 1 of Master bedroom saved to your account.")).toBeInTheDocument()
  })
})
