import { act, afterEach, beforeEach, describe, expect, it, renderHook, vi } from "@dekovino/testing"
import { SEARCH_DELAY_MS, useListPage } from "./useListPage"

const type = (hook: { current: ReturnType<typeof useListPage> }, value: string) =>
  act(() => hook.current.searchProps.onChange({ target: { value } } as never))

describe("useListPage", () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it("sends the search only after typing pauses", () => {
    const { result } = renderHook(() => useListPage())
    type(result, "o")
    type(result, "oa")
    type(result, "oak")
    expect(result.current.search).toBeUndefined()
    expect(result.current.pending).toBe(true)
    act(() => vi.advanceTimersByTime(SEARCH_DELAY_MS))
    expect(result.current.search).toBe("oak")
    expect(result.current.pending).toBe(false)
  })

  it("trims, caps at 256 characters and ignores text shorter than the minimum", () => {
    const { result } = renderHook(() => useListPage({ minSearchLength: 2 }))
    type(result, " a ")
    act(() => vi.advanceTimersByTime(SEARCH_DELAY_MS))
    expect(result.current.search).toBeUndefined()
    type(result, `  ${"x".repeat(300)}  `)
    act(() => vi.advanceTimersByTime(SEARCH_DELAY_MS))
    expect(result.current.search).toHaveLength(256)
  })

  it("searches at once on Enter and when the box is cleared", () => {
    const { result } = renderHook(() => useListPage())
    type(result, "oak")
    act(() => result.current.searchProps.onKeyDown({ key: "Enter", preventDefault: () => undefined } as never))
    expect(result.current.search).toBe("oak")
    type(result, "")
    act(() => vi.advanceTimersByTime(0))
    expect(result.current.search).toBeUndefined()
  })

  it("goes back to page 1 when the search, a filter or the page size changes", () => {
    let status = "all"
    const { result, rerender } = renderHook(() => useListPage({ resetOn: [status] }))
    act(() => result.current.setPage(4))
    expect(result.current.page).toEqual({ pageNumber: 4, pageSize: 12 })

    type(result, "oak")
    act(() => vi.advanceTimersByTime(SEARCH_DELAY_MS))
    expect(result.current.pageNumber).toBe(1)

    act(() => result.current.setPage(3))
    status = "Active"
    rerender()
    expect(result.current.pageNumber).toBe(1)

    act(() => result.current.setPage(2))
    act(() => result.current.setPageSize(50))
    expect(result.current.page).toEqual({ pageNumber: 1, pageSize: 50 })
  })
})
