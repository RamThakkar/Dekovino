import { describe, expect, it, render, screen, userEvent, within } from "@dekovino/testing"
import { usePagedRows } from "./ui"

function Demo({ count }: { count: number }) {
  const paged = usePagedRows(Array.from({ length: count }, (_, i) => `Row ${i + 1}`), "rows")
  return <div><ul aria-label="data">{paged.rows.map(row => <li key={row}>{row}</li>)}</ul>{paged.pager}</div>
}

describe("usePagedRows", () => {
  it("shows no controls when everything fits on one page", () => {
    render(<Demo count={5} />)
    expect(within(screen.getByRole("list", { name: "data" })).getAllByRole("listitem")).toHaveLength(5)
    expect(screen.queryByRole("navigation", { name: "rows pages" })).not.toBeInTheDocument()
  })

  it("splits a long list into pages of 12 and moves between them", async () => {
    window.scrollTo = () => undefined
    render(<Demo count={30} />)
    expect(within(screen.getByRole("list", { name: "data" })).getAllByRole("listitem")).toHaveLength(12)
    expect(screen.getByRole("navigation", { name: "rows pages" })).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: /next/i }))
    expect(screen.getByText("Row 13")).toBeInTheDocument()
    expect(screen.queryByText("Row 1")).not.toBeInTheDocument()
  })
})
