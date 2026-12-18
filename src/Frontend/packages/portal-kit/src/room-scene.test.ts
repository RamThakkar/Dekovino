import { describe, expect, it } from "vitest"
import { outlineWithHoles, smoothRing, surfaceFromHotspot, surfaceMask, SMOOTH_FROM } from "./room-scene"

const wall = [{ x: 0.1, y: 0.1 }, { x: 0.9, y: 0.1 }, { x: 0.9, y: 0.9 }, { x: 0.1, y: 0.9 }]
const clock = [{ x: 0.4, y: 0.4 }, { x: 0.6, y: 0.4 }, { x: 0.6, y: 0.6 }, { x: 0.4, y: 0.6 }]
const signedArea = (points: { x: number; y: number }[]) => points.reduce((sum, p, i) => { const q = points[(i + 1) % points.length]!; return sum + (p.x * q.y - q.x * p.y) }, 0) / 2

describe("outlineWithHoles", () => {
  it("returns the outline untouched when there are no holes", () => {
    expect(outlineWithHoles(wall, undefined)).toEqual(wall)
    expect(outlineWithHoles(wall, [])).toEqual(wall)
  })

  it("goes round a hole the opposite way so a plain polygon clip leaves it out", () => {
    const joined = outlineWithHoles(wall, [clock])
    // outline + hole + the bridge's two extra points
    expect(joined).toHaveLength(wall.length + clock.length + 3)
    // The hole's ring (between the bridge points) turns the other way from the wall.
    const first = [...clock].reverse()[0]!
    const start = joined.findIndex(p => p.x === first.x && p.y === first.y)
    const ring = joined.slice(start, start + clock.length)
    expect(Math.sign(signedArea(ring))).toBe(-Math.sign(signedArea(wall)))
  })

  it("builds a soft-edged mask with the hole cut out", () => {
    const surface = surfaceFromHotspot({ id: "a", name: "Wall", points: wall, holes: [clock] })
    expect(surface.holes).toHaveLength(1)
    const mask = decodeURIComponent(surfaceMask(surface))
    expect(mask).toContain("feGaussianBlur")
    expect(mask).toContain("fill-rule='evenodd'")
    // One path piece for the wall and one for the hole.
    expect((mask.match(/M/g) ?? []).length).toBe(2)
  })

  it("keeps every hole in the mask, including a many-point round one drawn first", () => {
    const round = Array.from({ length: 12 }, (_, i) => ({ x: 0.5 + 0.05 * Math.cos((i / 12) * 2 * Math.PI), y: 0.5 + 0.05 * Math.sin((i / 12) * 2 * Math.PI) }))
    const mask = decodeURIComponent(surfaceMask(surfaceFromHotspot({ id: "a", name: "Wall", points: wall, holes: [round, clock] })))
    const pieces = mask.match(/ d='([^']*)'/)![1]!.split("Z").filter(Boolean)
    expect(pieces).toHaveLength(3)
    // Every piece has real points (a smoothed round hole has many).
    for (const piece of pieces) expect(piece.split("L").length).toBeGreaterThanOrEqual(4)
    expect(pieces[1]!.split("L").length).toBeGreaterThan(12)
  })

  it("ignores a hole with fewer than three points", () => {
    expect(surfaceFromHotspot({ id: "a", name: "Wall", points: wall, holes: [[{ x: 0.5, y: 0.5 }]] }).holes).toEqual([])
    expect(outlineWithHoles(wall, [[{ x: 0.5, y: 0.5 }]])).toEqual(wall)
  })
})

describe("smoothRing", () => {
  const circle = (n: number) => Array.from({ length: n }, (_, i) => ({ x: 0.5 + 0.1 * Math.cos((i / n) * 2 * Math.PI), y: 0.5 + 0.1 * Math.sin((i / n) * 2 * Math.PI) }))

  it("leaves a shape with few corners (a box, a wall unit) sharp", () => {
    expect(smoothRing(clock)).toEqual(clock)
  })

  it("turns a many-point round object into a smooth curve that stays on the same circle", () => {
    const ring = circle(SMOOTH_FROM + 4)
    const smooth = smoothRing(ring)
    expect(smooth.length).toBeGreaterThan(ring.length * 3)
    for (const p of smooth) expect(Math.hypot(p.x - 0.5, p.y - 0.5)).toBeGreaterThan(0.095)
  })
})
