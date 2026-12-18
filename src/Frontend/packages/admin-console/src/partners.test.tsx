import { afterEach, describe, expect, fireEvent, it, http, HttpResponse, screen, setupMockServer, waitFor, within } from "@dekovino/testing"
import { fixtures, renderInApp, testApiBaseUrl as api } from "@dekovino/app-shell/testing"
import type { Brand, ClientDetail, DealerDetail } from "@dekovino/api-client"
import { PartnerConsole } from "./PartnerConsole"

const Icon = () => null
const all = ["Clients", "Dealers"].flatMap(area => ["View", "Add", "Edit"].map(action => `SuperAdmin.${area}.${action}`))
const admin = fixtures.user({ permissions: [...all, "SuperAdmin.Brands.View"] })
const today = new Date().toLocaleDateString("en-CA")

const alpha: ClientDetail = {
  id: "1a2b3c4d-5e6f-0718-293a-4b5c6d7e8f01", code: "CLI-0001", name: "Alpha Laminates", email: "alpha@sample.dekovino.local",
  gst: "24ABCDE1234F1Z5", enquiryMobile: "+919800000001", salesMobile: null, status: "Active", onboardedOn: "2026-01-10",
  accessValidTill: "2027-01-10", isAccessExpired: false, dealerCount: 1, hasSignIn: true, idProofUrl: null, createdAtUtc: "2026-01-10T09:00:00Z",
}
const brand: Brand = {
  id: "1a2b3c4d-5e6f-0718-293a-4b5c6d7e8f31", code: "BRD-001", clientId: alpha.id, name: "Alpha Gloss", categories: [],
  onboardedOn: "2026-01-10", accessValidTill: "2027-01-10", status: "Active", thumbnailUrl: null, productCount: 4,
}
const shah: DealerDetail = {
  id: "1a2b3c4d-5e6f-0718-293a-4b5c6d7e8f21", code: "DLR-0001", clientId: alpha.id, name: "Shah Interiors", mobile: "+919800000010",
  email: null, referenceCode: null, brands: [{ id: brand.id, code: brand.code, name: brand.name }], servicePincodes: ["380009"],
  status: "Active", onboardedOn: "2026-02-01", accessValidTill: null, isAccessExpired: false, lastReminderAtUtc: null,
  address: null, gst: null, hasSignIn: false, idProofUrl: null, createdAtUtc: "2026-02-01T09:00:00Z", activeBrandIds: [brand.id],
}

const paged = <T,>(items: T[]) => ({ items, totalCount: items.length, pageNumber: 1, pageSize: 100, totalPages: 1 })
const summary = ({ id, code, name, email, status, onboardedOn, accessValidTill, isAccessExpired, dealerCount }: ClientDetail) =>
  ({ id, code, name, email, status, onboardedOn, accessValidTill, isAccessExpired, dealerCount })
const server = setupMockServer()
afterEach(() => { history.replaceState(null, "", "/") })

/** A small partners backend: records what the screen sent and answers like the API. */
function backend(user = admin) {
  const calls: { method: string; path: string; body?: unknown }[] = []
  const record = async (request: Request, body = true) => {
    const path = new URL(request.url).pathname
    calls.push({ method: request.method, path, ...(body ? { body: await request.json() } : {}) })
  }
  let client = alpha
  server.use(
    http.get(`${api}/api/auth/me`, () => HttpResponse.json(user)),
    http.get(`${api}/api/partners/clients`, () => HttpResponse.json(paged([summary(client)]))),
    http.get(`${api}/api/partners/clients/:id`, () => HttpResponse.json(client)),
    http.post(`${api}/api/partners/clients`, async ({ request }) => {
      await record(request)
      return HttpResponse.json({ ...alpha, id: "1a2b3c4d-5e6f-0718-293a-4b5c6d7e8f02", code: "CLI-0002", name: "Beta Surfaces", dealerCount: 0 }, { status: 201 })
    }),
    http.post(`${api}/api/partners/clients/import`, async ({ request }) => { await record(request); return HttpResponse.json({ created: 2, codes: ["CLI-0002", "CLI-0003"] }) }),
    http.post(`${api}/api/partners/clients/:id/revoke`, async ({ request }) => {
      await record(request, false)
      client = { ...client, status: "Revoked" }
      return new HttpResponse(null, { status: 204 })
    }),
    http.post(`${api}/api/partners/clients/:id/renew`, async ({ request }) => { await record(request); return new HttpResponse(null, { status: 204 }) }),
    http.delete(`${api}/api/partners/clients/:id`, () => HttpResponse.json(
      { status: 409, title: "Conflict", detail: "Remove the client's dealers first.", errorCode: "ClientHasDealers" }, { status: 409 })),
    http.get(`${api}/api/partners/clients/:id/dealers`, () => HttpResponse.json(paged([shah]))),
    http.post(`${api}/api/partners/clients/:id/dealers`, async ({ request }) => { await record(request); return HttpResponse.json({ ...shah, id: "1a2b3c4d-5e6f-0718-293a-4b5c6d7e8f22", code: "DLR-0002", name: "Mehta Decor" }, { status: 201 }) }),
    http.get(`${api}/api/partners/dealers/:id`, ({ params }) => HttpResponse.json({ ...shah, id: params.id })),
    http.get(`${api}/api/catalogue/clients/:id/brands`, () => HttpResponse.json(paged([brand]))),
  )
  return calls
}

const signedIn = { accessToken: fixtures.tokens().accessToken }

/** The other mandatory client fields (GST, both contact numbers, access end date). */
const fillRest = async (user: { type: (el: HTMLElement, text: string) => Promise<void> }) => {
  await user.type(screen.getByLabelText("GST number"), "27AAPFU0939F1ZV")
  await user.type(screen.getByLabelText("Enquiry contact number"), "9876543210")
  await user.type(screen.getByLabelText("Sales contact number"), "9876543211")
  fireEvent.change(screen.getByLabelText("Access end date"), { target: { value: "2027-12-31" } })
}

const inTenDays = () => { const date = new Date(); date.setDate(date.getDate() + 10); return date.toLocaleDateString("en-CA") }

describe("Client management", () => {
  it("lists the clients from the API and opens one", async () => {
    backend()
    const { user } = renderInApp(<PartnerConsole kind="clients" Icon={Icon} />, signedIn)

    const table = await screen.findByRole("region", { name: "Clients" })
    expect(within(table).getByText("CLI-0001")).toBeInTheDocument()
    expect(within(table).getByText("alpha@sample.dekovino.local")).toBeInTheDocument()
    await user.click(within(table).getByRole("button", { name: "View details for Alpha Laminates" }))

    const facts = await screen.findByLabelText("Client details")
    expect(within(facts).getByText("24ABCDE1234F1Z5")).toBeInTheDocument()
    expect(location.hash).toBe(`#clients?record=${alpha.id}`)
  })

  it("onboards a client with the first password, after checking the passwords match", async () => {
    const calls = backend()
    const { user } = renderInApp(<PartnerConsole kind="clients" Icon={Icon} onboard />, signedIn)

    await user.type(await screen.findByLabelText("Company name"), "Beta Surfaces")
    await user.type(screen.getByLabelText("Login email"), "beta@sample.dekovino.local")
    await fillRest(user)
    await user.type(screen.getByLabelText("Password"), "Sample-Pass-2026!")
    await user.type(screen.getByLabelText("Confirm password"), "Sample-Pass-2026?")
    await user.click(screen.getByRole("button", { name: "Save client" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("The passwords do not match.")
    expect(calls).toEqual([])

    await user.clear(screen.getByLabelText("Confirm password"))
    await user.type(screen.getByLabelText("Confirm password"), "Sample-Pass-2026!")
    await user.click(screen.getByRole("button", { name: "Save client" }))

    expect(await screen.findByText("Client Beta Surfaces created.")).toBeInTheDocument()
    expect(calls).toEqual([{
      method: "POST", path: "/api/partners/clients", body: {
        name: "Beta Surfaces", email: "beta@sample.dekovino.local", gst: "27AAPFU0939F1ZV", enquiryMobile: "9876543210", salesMobile: "9876543211",
        onboardedOn: today, accessValidTill: "2027-12-31", idProofUploadKey: null, password: "Sample-Pass-2026!",
      },
    }])
    expect(location.hash).toBe("#clients?record=1a2b3c4d-5e6f-0718-293a-4b5c6d7e8f02")
  })

  it("shows the API's validation message on the form", async () => {
    backend()
    server.use(http.post(`${api}/api/partners/clients`, () => HttpResponse.json(
      { status: 400, title: "One or more validation errors occurred.", errors: { Email: ["This login email is already in use."] } }, { status: 400 })))
    const { user } = renderInApp(<PartnerConsole kind="clients" Icon={Icon} onboard />, signedIn)

    await user.type(await screen.findByLabelText("Company name"), "Beta Surfaces")
    await user.type(screen.getByLabelText("Login email"), "beta@sample.dekovino.local")
    await fillRest(user)
    await user.type(screen.getByLabelText("Password"), "Sample-Pass-2026!")
    await user.type(screen.getByLabelText("Confirm password"), "Sample-Pass-2026!")
    await user.click(screen.getByRole("button", { name: "Save client" }))

    expect(await screen.findByRole("alert")).toHaveTextContent("This login email is already in use.")
    expect(screen.getByRole("button", { name: "Save client" })).toBeEnabled()
  })

  it("marks every empty mandatory field red with a message, and checks the email, GSTIN, phone and password before sending anything", async () => {
    const calls = backend()
    const { user } = renderInApp(<PartnerConsole kind="clients" Icon={Icon} onboard />, signedIn)
    const save = () => user.click(screen.getByRole("button", { name: "Save client" }))

    await screen.findByLabelText("Company name")
    expect(screen.queryByLabelText("Client ID proof")).not.toBeInTheDocument()
    await save()
    expect(screen.getByLabelText("Company name")).toHaveAttribute("aria-invalid", "true")
    expect(screen.getByText("Company name is required.")).toBeInTheDocument()
    expect(screen.getByLabelText("GST number")).toHaveAttribute("aria-invalid", "true")
    expect(screen.getByLabelText("Access end date")).toHaveValue(inTenDays())
    expect(screen.getByLabelText("Password")).toHaveAttribute("aria-invalid", "true")
    await user.type(screen.getByLabelText("Company name"), "Beta Surfaces")
    expect(screen.getByLabelText("Company name")).not.toHaveAttribute("aria-invalid")
    expect(screen.queryByText("Company name is required.")).not.toBeInTheDocument()

    await user.type(screen.getByLabelText("Login email"), "beta.sample")
    await fillRest(user)
    await user.type(screen.getByLabelText("Password"), "short")
    await user.type(screen.getByLabelText("Confirm password"), "short")
    await save()
    expect(await screen.findByRole("alert")).toHaveTextContent("Enter a valid login email.")

    await user.clear(screen.getByLabelText("Login email"))
    await user.type(screen.getByLabelText("Login email"), "beta@sample.dekovino.local")
    await user.clear(screen.getByLabelText("GST number"))
    await user.type(screen.getByLabelText("GST number"), "27AAPFU0939F1ZX")
    await save()
    expect(screen.getByRole("alert")).toHaveTextContent("Enter a valid 15-character GSTIN.")
    expect(screen.getByRole("alert")).not.toHaveTextContent("leave it empty")

    await user.clear(screen.getByLabelText("GST number"))
    await user.type(screen.getByLabelText("GST number"), "27AAPFU0939F1ZV")
    await user.clear(screen.getByLabelText("Enquiry contact number"))
    await user.type(screen.getByLabelText("Enquiry contact number"), "12345")
    await save()
    expect(screen.getByRole("alert")).toHaveTextContent("Enter the enquiry contact number with 10 digits.")

    await user.clear(screen.getByLabelText("Enquiry contact number"))
    await user.type(screen.getByLabelText("Enquiry contact number"), "9876543210")
    await save()
    expect(screen.getByRole("alert")).toHaveTextContent("Use 12 or more characters")
    expect(calls).toEqual([])
  })

  it("revokes access, renews it, and explains why a client with dealers can't be removed", async () => {
    const calls = backend()
    history.replaceState(null, "", `#clients?record=${alpha.id}`)
    const { user } = renderInApp(<PartnerConsole kind="clients" Icon={Icon} />, signedIn)

    await user.click(await screen.findByRole("button", { name: "More actions" }))
    await user.click(screen.getByRole("menuitem", { name: "Revoke access" }))
    expect(await screen.findByText("Alpha Laminates's access is revoked.")).toBeInTheDocument()
    await waitFor(() => expect(within(screen.getByLabelText("Client details")).getByText("Revoked")).toBeInTheDocument())

    await user.click(screen.getByRole("button", { name: "More actions" }))
    await user.click(screen.getByRole("menuitem", { name: "Renew Activation" }))
    fireEvent.change(screen.getByLabelText("New access end date"), { target: { value: "2028-03-31" } })
    await user.click(screen.getByRole("button", { name: "Renew Activation" }))
    expect(await screen.findByText("Alpha Laminates's access is renewed until 2028-03-31.")).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "More actions" }))
    await user.click(screen.getByRole("menuitem", { name: "Remove record" }))
    await user.click(screen.getByRole("button", { name: "Confirm removal" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Remove the client's dealers first.")

    expect(calls.map(call => `${call.method} ${call.path}`)).toEqual([
      `POST /api/partners/clients/${alpha.id}/revoke`,
      `POST /api/partners/clients/${alpha.id}/renew`,
    ])
    expect(calls[1]?.body).toEqual({ accessValidTill: "2028-03-31" })
  })

  it("imports clients from a CSV file", async () => {
    const calls = backend()
    const { user } = renderInApp(<PartnerConsole kind="clients" Icon={Icon} />, signedIn)
    const csv = "name,email,validTill\nBeta Surfaces,beta@sample.dekovino.local,2027-06-30\nGamma Decor,gamma@sample.dekovino.local,\n"

    await user.upload(await screen.findByLabelText("Import clients CSV"), new File([csv], "clients.csv", { type: "text/csv" }))

    expect(await screen.findByText("Imported 2 clients: CLI-0002, CLI-0003.")).toBeInTheDocument()
    expect(calls[0]?.body).toEqual({ rows: [
      { name: "Beta Surfaces", email: "beta@sample.dekovino.local", gst: null, enquiryMobile: null, salesMobile: null, onboardedOn: null, accessValidTill: "2027-06-30" },
      { name: "Gamma Decor", email: "gamma@sample.dekovino.local", gst: null, enquiryMobile: null, salesMobile: null, onboardedOn: null, accessValidTill: null },
    ] })
  })

  it("reads dates Excel rewrote (31-12-2030, 31/12/2030) and semicolon files, and names the row of a date it cannot read", async () => {
    const calls = backend()
    const { user } = renderInApp(<PartnerConsole kind="clients" Icon={Icon} />, signedIn)
    const upload = async (csv: string) => user.upload(await screen.findByLabelText("Import clients CSV"), new File([csv], "clients.csv", { type: "text/csv" }))

    await upload("name;email;onboarded;validTill\nBeta Surfaces;beta@sample.dekovino.local;1/12/2026;31-12-2030\nGamma Decor;gamma@sample.dekovino.local;;31/12/2031\n")
    expect(await screen.findByText(/^Imported 2 clients/)).toBeInTheDocument()
    expect(calls[0]?.body).toEqual({ rows: [
      { name: "Beta Surfaces", email: "beta@sample.dekovino.local", gst: null, enquiryMobile: null, salesMobile: null, onboardedOn: "2026-12-01", accessValidTill: "2030-12-31" },
      { name: "Gamma Decor", email: "gamma@sample.dekovino.local", gst: null, enquiryMobile: null, salesMobile: null, onboardedOn: null, accessValidTill: "2031-12-31" },
    ] })

    await upload("name,email,validTill\nDelta,delta@sample.dekovino.local,soon\n")
    expect(await screen.findByRole("alert")).toHaveTextContent('Row 2: validTill "soon" is not a date.')
    expect(calls).toHaveLength(1)
  })

  it("shows nothing but a notice without the Clients permission", async () => {
    backend(fixtures.user({ permissions: ["SuperAdmin.Overview.View"] }))
    renderInApp(<PartnerConsole kind="clients" Icon={Icon} />, signedIn)
    expect(await screen.findByRole("heading", { name: "Access restricted" })).toBeInTheDocument()
    expect(screen.queryByRole("region", { name: "Clients" })).not.toBeInTheDocument()
  })
})

describe("Dealer management", () => {
  it("adds a dealer for the chosen client with one of the client's brands", async () => {
    const calls = backend()
    history.replaceState(null, "", `#dealers?client=${alpha.id}`)
    const { user } = renderInApp(<PartnerConsole kind="dealers" Icon={Icon} />, signedIn)

    expect(await screen.findByRole("heading", { name: "Alpha Laminates dealers" })).toBeInTheDocument()
    expect(within(await screen.findByRole("region", { name: "Dealers" })).getByText("Shah Interiors")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Add dealer" }))

    await user.type(screen.getByLabelText("Dealer name"), "Mehta Decor")
    await user.type(screen.getByLabelText("Login mobile number"), "+919800000011")
    await user.type(screen.getByLabelText("Service pincodes"), "380009, 380015")
    await user.type(screen.getByLabelText("Password"), "Sample-Pass-2026!")
    await user.type(screen.getByLabelText("Confirm password"), "Sample-Pass-2026!")
    await user.click(screen.getByRole("button", { name: "Save dealer" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Choose at least one brand for the dealer.")

    await user.click(await screen.findByRole("checkbox", { name: /Alpha Gloss/ }))
    await user.click(screen.getByRole("button", { name: "Save dealer" }))

    expect(await screen.findByText("Dealer Mehta Decor created.")).toBeInTheDocument()
    expect(calls).toEqual([{
      method: "POST", path: `/api/partners/clients/${alpha.id}/dealers`, body: {
        name: "Mehta Decor", mobile: "+919800000011", email: null, referenceCode: null, address: null, gst: null,
        brandIds: [brand.id], servicePincodes: ["380009", "380015"], onboardedOn: today, accessValidTill: inTenDays(),
        idProofUploadKey: null, password: "Sample-Pass-2026!",
      },
    }])
  })

  it("starts from the client directory when no client is chosen", async () => {
    backend()
    const { user } = renderInApp(<PartnerConsole kind="dealers" Icon={Icon} />, signedIn)

    const directory = await screen.findByLabelText("Choose client")
    await user.click(within(directory).getByRole("button", { name: /Alpha Laminates/ }))
    expect(location.hash).toBe(`#dealers?client=${alpha.id}`)
    expect(await screen.findByRole("heading", { name: "Alpha Laminates dealers" })).toBeInTheDocument()
  })
})
