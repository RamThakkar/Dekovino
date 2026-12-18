import { describe, expect, it } from "vitest"
import { homography, isValidPlane, planeFromOutline, planeSpace, project, rectQuad, type Quad } from "./perspective"

const near = (a: number, b: number) => expect(a).toBeCloseTo(b, 6)

describe("perspective", () => {
  // A wall seen at an angle: the far (right) edge is shorter than the near (left) edge.
  const wall: Quad = [{ x: 0.1, y: 0.1 }, { x: 0.9, y: 0.25 }, { x: 0.9, y: 0.7 }, { x: 0.1, y: 0.9 }]

  it("maps the four corners of the flat rectangle exactly onto the plane corners", () => {
    const h = homography(rectQuad(100, 50), wall)
    ;[{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 50 }, { x: 0, y: 50 }].forEach((corner, i) => {
      const out = project(h, corner)
      near(out.x, wall[i]!.x); near(out.y, wall[i]!.y)
    })
  })

  it("keeps straight lines straight and makes the far side of the design smaller", () => {
    const h = homography(rectQuad(100, 50), wall)
    const mid = project(h, { x: 50, y: 25 })
    // The centre of a tilted rectangle sits nearer the long edge than the plain average of the corners.
    const average = { x: (wall[0].x + wall[1].x + wall[2].x + wall[3].x) / 4, y: (wall[0].y + wall[1].y + wall[2].y + wall[3].y) / 4 }
    expect(Math.abs(mid.x - average.x)).toBeGreaterThan(0.01)
    // Two equal steps along the top edge are not equal on screen (foreshortening).
    const a = project(h, { x: 0, y: 0 }), b = project(h, { x: 50, y: 0 }), c = project(h, { x: 100, y: 0 })
    expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeGreaterThan(Math.hypot(c.x - b.x, c.y - b.y))
  })

  it("refuses four corners in a line", () => {
    expect(() => homography(rectQuad(1, 1), [{ x: 0, y: 0 }, { x: 0.3, y: 0.3 }, { x: 0.6, y: 0.6 }, { x: 0.9, y: 0.9 }])).toThrow()
  })

  it("accepts a convex plane and rejects a bow-tie or a dent", () => {
    expect(isValidPlane(wall)).toBe(true)
    expect(isValidPlane([wall[0], wall[2], wall[1], wall[3]])).toBe(false)
    expect(isValidPlane([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0.2, y: 0.2 }, { x: 0, y: 1 }])).toBe(false)
    expect(isValidPlane(wall.slice(0, 3))).toBe(false)
  })

  it("guesses a plane from an outline's four extreme corners", () => {
    const outline = [{ x: 0.2, y: 0.2 }, { x: 0.5, y: 0.18 }, { x: 0.8, y: 0.3 }, { x: 0.82, y: 0.7 }, { x: 0.5, y: 0.82 }, { x: 0.18, y: 0.75 }]
    const plane = planeFromOutline(outline)
    expect(isValidPlane(plane)).toBe(true)
    expect(plane[0].x).toBeLessThan(plane[1].x)
    expect(plane[0].y).toBeLessThan(plane[3].y)
  })

  it("repeats the design at its real size when the wall's size is known", () => {
    const space = planeSpace({ widthCm: 360, heightCm: 240, textureWidthCm: 122 }, 2)
    expect(space).toMatchObject({ w: 360, h: 240, tileW: 122, tileH: 61, repeat: true })
    expect(planeSpace({}, 2)).toMatchObject({ repeat: false })
    expect(planeSpace({ widthCm: 360, heightCm: 240 }, 2).tileW).toBe(122)
  })
})

describe("planeFromOutline covers an irregular outline", () => {
  it("keeps the extreme-corner quad when it holds every point", () => {
    const box = [{ x: 0.1, y: 0.1 }, { x: 0.9, y: 0.12 }, { x: 0.9, y: 0.8 }, { x: 0.1, y: 0.8 }]
    expect(planeFromOutline(box)).toEqual(box)
  })

  it("falls back to the bounding box when a bulge sticks out of the extreme-corner quad", () => {
    // A notch-shaped outline whose top middle rises above the line between the two top corners.
    const outline = [{ x: 0.1, y: 0.3 }, { x: 0.5, y: 0.05 }, { x: 0.9, y: 0.3 }, { x: 0.9, y: 0.8 }, { x: 0.1, y: 0.8 }]
    const plane = planeFromOutline(outline)
    const ys = plane.map(p => p.y)
    expect(Math.min(...ys)).toBeLessThanOrEqual(0.05)
  })
})
