import { act, afterEach, beforeEach, describe, expect, it, renderHook, vi } from "@dekovino/testing"
import { useFoldablePanels } from "./visualizer"

describe("visualizer tool panels", () => {
  beforeEach(() => {
    document.body.innerHTML = '<div class="studio-room-picker"></div>'
    localStorage.clear()
    vi.useFakeTimers()
    window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }) as unknown as typeof window.matchMedia
  })
  afterEach(() => vi.useRealTimers())

  it("starts open, slides away by itself after a few seconds and remembers it", () => {
    const { result } = renderHook(() => useFoldablePanels())
    expect(result.current.folded).toEqual({ rooms: false, materials: false, dock: false })
    act(() => { vi.advanceTimersByTime(6000) })
    expect(result.current.folded).toEqual({ rooms: true, materials: true, dock: true })
    expect(localStorage.getItem("dk-visualizer-panels")).toBeNull()
  })

  it("slides away again on a later visit even if an old value was stored", () => {
    localStorage.setItem("dk-visualizer-panels", JSON.stringify({ rooms: true, materials: true, dock: true }))
    const { result } = renderHook(() => useFoldablePanels())
    expect(result.current.folded).toEqual({ rooms: false, materials: false, dock: false })
    act(() => { vi.advanceTimersByTime(6000) })
    expect(result.current.folded).toEqual({ rooms: true, materials: true, dock: true })
    expect(localStorage.getItem("dk-visualizer-panels")).toBeNull()
  })

  it("stays open when the customer starts using a panel", () => {
    const panel = document.createElement("div"); panel.className = "studio-materials"; document.body.append(panel)
    const { result } = renderHook(() => useFoldablePanels())
    act(() => { panel.dispatchEvent(new Event("pointerover", { bubbles: true })); vi.advanceTimersByTime(6000) })
    expect(result.current.folded.materials).toBe(false)
    panel.remove()
  })

  it("brings materials and the editing bar back on a hotspot tap and tucks them away again", () => {
    const { result } = renderHook(() => useFoldablePanels())
    act(() => { vi.advanceTimersByTime(6000) })
    act(() => result.current.openForEditing())
    expect(result.current.folded).toEqual({ rooms: true, materials: false, dock: false })
    act(() => result.current.tuckAfterHotspot())
    expect(result.current.folded).toEqual({ rooms: true, materials: true, dock: true })
  })

  it("an arrow toggles one panel", () => {
    const { result } = renderHook(() => useFoldablePanels())
    act(() => result.current.fold("rooms"))
    expect(result.current.folded.rooms).toBe(true)
    act(() => result.current.fold("rooms"))
    expect(result.current.folded.rooms).toBe(false)
  })
})
