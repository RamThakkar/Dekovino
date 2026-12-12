import { describe, expect, it, render, screen, userEvent } from "@dekovino/testing"
import { BrandChips } from "./shared"

const brands = (prefix: string) => ["A", "B", "C", "D"].map(n => ({ id: prefix + n, name: `${prefix} ${n}` }))

describe("BrandChips +N more", () => {
  it("shows only one list at a time and hides it when focus moves away", async () => {
    const user = userEvent.setup()
    render(<><BrandChips brands={brands("First")} /><BrandChips brands={brands("Second")} /></>)
    const [one, two] = screen.getAllByRole("button", { name: /show all 4 brands/i })
    const open = () => document.querySelectorAll(".brand-more.is-open").length
    await user.click(one!)
    expect(open()).toBe(1)
    await user.hover(two!)
    expect(open()).toBe(1)
    expect(two!.closest(".brand-more")!.classList.contains("is-open")).toBe(true)
    await user.keyboard("{Escape}")
    await user.unhover(two!)
    expect(open()).toBe(0)
  })
})
