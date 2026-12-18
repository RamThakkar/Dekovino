import { render, screen } from "@dekovino/testing"
import { describe, expect, it } from "vitest"
import { SurfaceTexture } from "@dekovino/portal-kit/SurfaceTexture"
import { surfaceFromHotspot } from "@dekovino/portal-kit/room-scene"

const outline = [{ x: 0.3, y: 0.2 }, { x: 0.8, y: 0.3 }, { x: 0.8, y: 0.7 }, { x: 0.3, y: 0.8 }]

describe("SurfaceTexture", () => {
  it("cuts the picture to the outline when the surface is not angled", () => {
    render(<SurfaceTexture surface={surfaceFromHotspot({ id: "a", name: "Wall", points: outline })} imageUrl="/t.png" alt="Oak on Wall" className="tex" />)
    expect(screen.getByAltText("Oak on Wall").tagName).toBe("IMG")
  })

  it("lays the picture on an angled plane", () => {
    render(<SurfaceTexture surface={surfaceFromHotspot({ id: "a", name: "Wall", points: outline, plane: outline, realWidthCm: 400, realHeightCm: 240 })} imageUrl="/t.png" alt="Oak on Wall" className="tex" />)
    const box = screen.getByRole("img", { name: "Oak on Wall" })
    expect(box.tagName).toBe("DIV")
    expect(box.getAttribute("data-surface-id")).toBe("a")
  })

  it("ignores an angled plane whose corners cross over", () => {
    const bowTie = [outline[0]!, outline[2]!, outline[1]!, outline[3]!]
    render(<SurfaceTexture surface={surfaceFromHotspot({ id: "a", name: "Wall", points: outline, plane: bowTie })} imageUrl="/t.png" alt="Oak on Wall" className="tex" />)
    expect(screen.getByAltText("Oak on Wall").tagName).toBe("IMG")
  })
})
