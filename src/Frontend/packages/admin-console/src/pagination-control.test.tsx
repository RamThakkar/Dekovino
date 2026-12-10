import { describe, expect, it, render, screen, userEvent, vi } from "@dekovino/testing"
import { Pagination, pageItems } from "@dekovino/portal-kit/Pagination"

describe("pageItems", () => {
  it("lists every page when there are few", () => {
    expect(pageItems(2, 5)).toEqual([1, 2, 3, 4, 5])
  })
  it("keeps the first, the last and the current page's neighbours, with gaps", () => {
    expect(pageItems(10, 20)).toEqual([1, "gap", 9, 10, 11, "gap", 20])
    expect(pageItems(1, 20)).toEqual([1, 2, 3, 4, 5, "gap", 20])
    expect(pageItems(20, 20)).toEqual([1, "gap", 16, 17, 18, 19, 20])
  })
})

describe("Pagination", () => {
  it("shows where the user is and moves between pages", async () => {
    const onPage = vi.fn()
    render(<Pagination label="orders" pageNumber={2} pageSize={20} totalCount={134} onPage={onPage} onPageSize={vi.fn()} />)
    expect(screen.getByRole("navigation", { name: "orders pages" })).toHaveTextContent("21–40 of 134 ordersPer page")
    expect(screen.getByRole("button", { name: "Page 2" })).toHaveAttribute("aria-current", "page")
    await userEvent.click(screen.getByRole("button", { name: "Next page" }))
    await userEvent.click(screen.getByRole("button", { name: "Page 7" }))
    await userEvent.click(screen.getByRole("button", { name: "Page 2" }))
    expect(onPage.mock.calls).toEqual([[3], [7]])
  })

  it("is hidden when everything fits on one page and there is no page-size choice", () => {
    render(<Pagination label="orders" pageNumber={1} pageSize={20} totalCount={8} onPage={vi.fn()} />)
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument()
  })

  it("moves to the last page when the current one no longer exists", () => {
    const onPage = vi.fn()
    render(<Pagination label="orders" pageNumber={5} pageSize={20} totalCount={41} onPage={onPage} />)
    expect(onPage).toHaveBeenCalledWith(3)
  })
})
