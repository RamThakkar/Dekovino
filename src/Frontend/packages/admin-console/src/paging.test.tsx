import { describe, expect, it, http, HttpResponse, screen, setupMockServer, waitFor, within } from "@dekovino/testing"
import { fixtures, renderInApp, testApiBaseUrl as api } from "@dekovino/app-shell/testing"
import { PincodeConsole } from "./PincodeConsole"

const Icon = () => null
const admin = fixtures.user({ permissions: ["View", "Add", "Edit"].map(action => `SuperAdmin.Pincodes.${action}`) })
const signedIn = { accessToken: fixtures.tokens().accessToken }
const server = setupMockServer()

// 45 pincodes on the server; the API answers one page at a time, like the real one.
const all = Array.from({ length: 45 }, (_, i) => ({
  id: `1a2b3c4d-5e6f-0718-293a-4b5c6d7e${String(i).padStart(4, "0")}`, code: String(380001 + i), region: i % 2 ? "Ahmedabad" : "Surat",
  isServiceable: true, createdAtUtc: "2026-11-01T09:00:00Z",
}))

function backend() {
  const calls: URLSearchParams[] = []
  server.use(
    http.get(`${api}/api/auth/me`, () => HttpResponse.json(admin)),
    http.get(`${api}/api/serviceability/pincodes`, ({ request }) => {
      const query = new URL(request.url).searchParams
      calls.push(query)
      const search = query.get("search") ?? ""
      const pageNumber = Number(query.get("pageNumber") ?? 1)
      const pageSize = Number(query.get("pageSize") ?? 20)
      const rows = all.filter(row => !search || row.code.includes(search) || row.region.toLowerCase().includes(search.toLowerCase()))
      return HttpResponse.json({
        items: rows.slice((pageNumber - 1) * pageSize, pageNumber * pageSize), totalCount: rows.length,
        pageNumber, pageSize, totalPages: Math.max(1, Math.ceil(rows.length / pageSize)),
      })
    }),
  )
  return calls
}

const rows = () => within(screen.getByRole("region", { name: "Pincodes" })).getAllByRole("row").slice(1)

describe("Paged lists with search as you type", () => {
  it("shows 12 rows a page with the total, and moves between pages", async () => {
    const calls = backend()
    const { user } = renderInApp(<PincodeConsole Icon={Icon} />, signedIn)

    const pages = await screen.findByRole("navigation", { name: "pincodes pages" })
    expect(pages).toHaveTextContent("1–12 of 45")
    expect(screen.getByText("45 records")).toBeInTheDocument()
    expect(rows()).toHaveLength(12)
    expect(within(pages).getByRole("button", { name: "Previous page" })).toBeDisabled()
    expect(within(pages).getByRole("button", { name: "Page 1" })).toHaveAttribute("aria-current", "page")

    await user.click(within(pages).getByRole("button", { name: "Page 4" }))
    await waitFor(() => expect(pages).toHaveTextContent("37–45 of 45"))
    expect(rows()).toHaveLength(9)
    expect(within(pages).getByRole("button", { name: "Next page" })).toBeDisabled()
    expect(calls.at(-1)?.get("pageNumber")).toBe("4")

    await user.click(within(pages).getByRole("button", { name: "Previous page" }))
    await waitFor(() => expect(pages).toHaveTextContent("25–36 of 45"))

    await user.selectOptions(within(pages).getByLabelText("Per page"), "48")
    await waitFor(() => expect(rows()).toHaveLength(45))
    expect(calls.at(-1)?.get("pageNumber")).toBe("1")
    expect(calls.at(-1)?.get("pageSize")).toBe("48")
  })

  it("searches once typing pauses, without a request per key, and goes back to page 1", async () => {
    const calls = backend()
    const { user } = renderInApp(<PincodeConsole Icon={Icon} />, signedIn)
    const pages = await screen.findByRole("navigation", { name: "pincodes pages" })
    await user.click(within(pages).getByRole("button", { name: "Page 2" }))
    await waitFor(() => expect(calls.at(-1)?.get("pageNumber")).toBe("2"))
    const before = calls.length

    await user.type(screen.getByLabelText("Search pincodes"), "Surat")
    await waitFor(() => expect(calls.at(-1)?.get("search")).toBe("Surat"))
    // One request for the whole word, not one per letter.
    expect(calls.slice(before).filter(query => query.get("search"))).toHaveLength(1)
    expect(calls.at(-1)?.get("pageNumber")).toBe("1")
    await waitFor(() => expect(screen.getByText("23 records")).toBeInTheDocument())

    // Clearing the box shows the whole list straight away.
    await user.clear(screen.getByLabelText("Search pincodes"))
    await waitFor(() => expect(screen.getByText("45 records")).toBeInTheDocument())
    expect(calls.at(-1)?.get("search")).toBeNull()
  })

  it("searches at once on Enter", async () => {
    const calls = backend()
    const { user } = renderInApp(<PincodeConsole Icon={Icon} />, signedIn)
    await screen.findByRole("navigation", { name: "pincodes pages" })

    await user.type(screen.getByLabelText("Search pincodes"), "38004{Enter}")
    await waitFor(() => expect(calls.at(-1)?.get("search")).toBe("38004"))
    await waitFor(() => expect(screen.getByText("6 records")).toBeInTheDocument())
    // Everything fits on one page: the pager stays, as in the design, with one page.
    const pages = screen.getByRole("navigation", { name: "pincodes pages" })
    expect(pages).toHaveTextContent("1–6 of 6")
    expect(within(pages).getByRole("button", { name: "Next page" })).toBeDisabled()
  })
})
