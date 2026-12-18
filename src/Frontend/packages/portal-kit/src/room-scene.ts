/**
 * A room photo with surfaces a design can be painted on: shared by the designer's hotspot
 * editor and the customer's visualizer, so both show a room exactly the same way.
 * Coordinates are fractions of the photo (0 to 1). A surface is its box (x, y, w, h) and
 * its outline inside that box (clip).
 */
import { homography, planeSpace, project, rectQuad, type PlaneLayout, type Quad } from "./perspective"

export interface ScenePoint {
  x: number
  y: number
}

export interface Surface {
  id: string
  name: string
  x: number
  y: number
  w: number
  h: number
  clip: [number, number][]
  /** An angled surface: its four corners in the photo, and how the design is laid on it. Without it the design is simply cut to the outline. */
  plane?: Quad
  layout?: PlaneLayout
  /** Areas inside the outline that stay as the photo (a clock, a socket), as points on the whole photo. */
  holes?: ScenePoint[][]
}

export interface RoomImage {
  id: string
  name: string
  image: string
  surfaces: Surface[]
}

/** The product painted on each surface (by surface id). */
export type Assignments = Record<string, { productId: string; name: string; imageUrl: string }>

/** How much of a texture shows through the photo's light and shadows. */
export const TEXTURE_OPACITY = 0.67

/** A surface from a hotspot's outline (its corners on the photo). */
export function surfaceFromPoints(id: string, name: string, points: readonly ScenePoint[]): Surface {
  const xs = points.map(p => p.x), ys = points.map(p => p.y)
  const x = Math.min(...xs), y = Math.min(...ys)
  const w = Math.max(Math.max(...xs) - x, 0.0001), h = Math.max(Math.max(...ys) - y, 0.0001)
  return { id, name, x, y, w, h, clip: points.map(p => [(p.x - x) / w, (p.y - y) / h]) }
}

/** The fields of a designer's hotspot that make a surface (so the editor and the customer see the same thing). */
export interface HotspotLike {
  id: string
  name: string
  points: readonly ScenePoint[]
  plane?: readonly ScenePoint[] | null
  realWidthCm?: number | null
  realHeightCm?: number | null
  textureWidthCm?: number | null
  textureRotation?: number | null
  holes?: readonly (readonly ScenePoint[])[] | null
}

/** A surface from a hotspot: its outline, plus the angled plane and real size when the designer set them. */
export function surfaceFromHotspot(hotspot: HotspotLike): Surface {
  const surface = surfaceFromPoints(hotspot.id, hotspot.name, hotspot.points)
  if (hotspot.holes?.length) surface.holes = hotspot.holes.filter(h => h.length >= 3).map(h => h.map(p => ({ x: p.x, y: p.y })))
  if (hotspot.plane?.length === 4) {
    surface.plane = hotspot.plane.map(p => ({ x: p.x, y: p.y })) as Quad
    surface.layout = { widthCm: hotspot.realWidthCm ?? null, heightCm: hotspot.realHeightCm ?? null, textureWidthCm: hotspot.textureWidthCm ?? null, rotation: hotspot.textureRotation ?? 0 }
  }
  return surface
}

/** The outline of a surface as points on the whole photo. */
export const surfaceOutline = (surface: Surface): ScenePoint[] => surface.clip.map(([cx, cy]) => ({ x: surface.x + cx * surface.w, y: surface.y + cy * surface.h }))

const area = (points: readonly ScenePoint[]) => points.reduce((sum, p, i) => { const q = points[(i + 1) % points.length]!; return sum + (p.x * q.y - q.x * p.y) }, 0) / 2

/**
 * One outline that goes around the surface and also around each hole, joined by a hairline
 * bridge and turning the opposite way, so a plain polygon clip (CSS or canvas) leaves the holes out.
 */
export function outlineWithHoles(outline: readonly ScenePoint[], holes: readonly (readonly ScenePoint[])[] | undefined): ScenePoint[] {
  const result = [...outline]
  if (!holes?.length || outline.length < 3) return result
  const outer = area(outline)
  for (const raw of holes) {
    if (raw.length < 3) continue
    const hole = smoothRing(raw)
    const ring = Math.sign(area(hole)) === Math.sign(outer) ? [...hole].reverse() : [...hole]
    const start = ring[0]!
    let near = 0, best = Infinity
    result.forEach((p, i) => { const d = (p.x - start.x) ** 2 + (p.y - start.y) ** 2; if (d < best) { best = d; near = i } })
    const anchor = result[near]!
    result.splice(near + 1, 0, { ...anchor }, ...ring.map(p => ({ ...p })), { ...start }, { ...anchor })
  }
  return result
}

/** How soft the edge of a laminate is, in pixels of a 1000-pixel-wide photo: enough to hide jagged edges, too little to blur the wall edge. */
export const EDGE_FEATHER = 1.1
/** A round cut-out drawn with this many points or more is smoothed into a curve. */
export const SMOOTH_FROM = 8

/** A closed curve through the points (Catmull-Rom), so a round object drawn with a few points comes out round, not faceted. */
export function smoothRing(ring: readonly ScenePoint[], steps = 6): ScenePoint[] {
  const n = ring.length
  if (n < SMOOTH_FROM) return ring.map(p => ({ ...p }))
  const out: ScenePoint[] = []
  for (let i = 0; i < n; i++) {
    const p0 = ring[(i + n - 1) % n]!, p1 = ring[i]!, p2 = ring[(i + 1) % n]!, p3 = ring[(i + 2) % n]!
    for (let s = 0; s < steps; s++) {
      const t = s / steps, t2 = t * t, t3 = t2 * t
      const at = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3)
      out.push({ x: at(p0.x, p1.x, p2.x, p3.x), y: at(p0.y, p1.y, p2.y, p3.y) })
    }
  }
  return out
}

const ringPath = (ring: readonly ScenePoint[], map: (p: ScenePoint) => [number, number]) =>
  `M${ring.map(p => map(p).map(v => Math.round(v * 100) / 100).join(" ")).join("L")}Z`

/**
 * A soft-edged mask (an SVG picture, for CSS mask-image) of a surface with its holes. `frame` maps
 * a photo point into the mask's 0-1000 square; `blur` is the edge softness in that square's units.
 */
export function surfaceMask(surface: Surface, frame: "stage" | "box" = "stage"): string {
  const outline = surfaceOutline(surface)
  const map = (p: ScenePoint): [number, number] => frame === "stage" ? [p.x * 1000, p.y * 1000] : [((p.x - surface.x) / surface.w) * 1000, ((p.y - surface.y) / surface.h) * 1000]
  // The photo is about 4:3, so the same number of pixels is 4/3 more units up and down.
  const bx = frame === "stage" ? EDGE_FEATHER : EDGE_FEATHER / surface.w
  const by = frame === "stage" ? EDGE_FEATHER * 1.33 : (EDGE_FEATHER * 1.33) / surface.h
  const d = [outline, ...(surface.holes ?? []).map(hole => smoothRing(hole))].map(ring => ringPath(ring, map)).join("")
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1000 1000' preserveAspectRatio='none'><defs><filter id='f' x='-10%' y='-10%' width='120%' height='120%'><feGaussianBlur stdDeviation='${Math.round(bx * 100) / 100} ${Math.round(by * 100) / 100}'/></filter></defs><path filter='url(#f)' fill-rule='evenodd' d='${d}'/></svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
}

/** The CSS that cuts an element to a surface with soft edges (with the prefixed name for older browsers). */
export const maskStyle = (surface: Surface, frame: "stage" | "box" = "stage") => {
  const image = surfaceMask(surface, frame)
  return { maskImage: image, WebkitMaskImage: image, maskSize: "100% 100%", WebkitMaskSize: "100% 100%", maskRepeat: "no-repeat", WebkitMaskRepeat: "no-repeat" } as const
}

/** Positions a texture over its surface (an absolutely positioned image). */
export const surfaceStyle = (surface: Surface) => ({
  left: `${surface.x * 100}%`,
  top: `${surface.y * 100}%`,
  width: `${surface.w * 100}%`,
  height: `${surface.h * 100}%`,
  ...maskStyle(surface, "box"),
})

/** Where a surface's number badge goes: the middle of its box. */
export const surfaceCentre = (surface: Surface) => ({ left: `${(surface.x + surface.w / 2) * 100}%`, top: `${(surface.y + surface.h / 2) * 100}%` })

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.crossOrigin = "anonymous"
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error("A picture of the room could not be loaded."))
    image.src = src
  })
}

/**
 * Draws a picture onto an angled plane: the picture is first laid out flat at its real size
 * (repeating like tiles or planks), then pasted onto the plane in many small triangles, each
 * stretched to follow the perspective.
 */
export function drawOnPlane(context: CanvasRenderingContext2D, texture: CanvasImageSource & { width: number; height: number }, plane: Quad, layout: PlaneLayout, width: number, height: number) {
  const aspect = texture.width / (texture.height || 1)
  const space = planeSpace(layout, aspect)
  // The flat sheet: at most ~2000 px on its long side.
  const scale = Math.min(1, 2000 / Math.max(space.w, space.h))
  const sw = Math.max(2, Math.round(space.w * scale)), sh = Math.max(2, Math.round(space.h * scale))
  const sheet = document.createElement("canvas")
  sheet.width = sw
  sheet.height = sh
  const flat = sheet.getContext("2d")
  if (!flat) return
  if (space.repeat) {
    const tw = space.tileW * scale, th = space.tileH * scale
    flat.save()
    flat.translate(sw / 2, sh / 2)
    flat.rotate((space.rotation * Math.PI) / 180)
    const reach = Math.hypot(sw, sh)
    for (let x = -Math.ceil(reach / tw / 2) * tw; x < reach; x += tw) {
      for (let y = -Math.ceil(reach / th / 2) * th; y < reach; y += th) flat.drawImage(texture, x, y, tw + 0.5, th + 0.5)
    }
    flat.restore()
  } else {
    flat.drawImage(texture, 0, 0, sw, sh)
  }
  // Paste onto a see-through layer first, so the little overlaps between triangles don't multiply twice.
  const layer = document.createElement("canvas")
  layer.width = width
  layer.height = height
  const target = layer.getContext("2d")
  if (!target) return
  const h = homography(rectQuad(1, 1), plane.map(p => ({ x: p.x * width, y: p.y * height })))
  const n = 24
  const at = (i: number, j: number) => { const o = project(h, { x: i / n, y: j / n }); return o }
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const a = { u: i / n, v: j / n }, b = { u: (i + 1) / n, v: j / n }, c = { u: (i + 1) / n, v: (j + 1) / n }, d = { u: i / n, v: (j + 1) / n }
      for (const tri of [[a, b, c], [a, c, d]] as const) drawTriangle(target, sheet, tri.map(t => ({ u: t.u * sw, v: t.v * sh })), tri.map(t => at(t.u * n, t.v * n)))
    }
  }
  context.drawImage(layer, 0, 0)
}

/** Draws the triangle `src` (in the picture) onto the triangle `dst` (on the photo). */
function drawTriangle(context: CanvasRenderingContext2D, image: CanvasImageSource, src: { u: number; v: number }[], dst: Pt2[]) {
  const [s0, s1, s2] = src as [{ u: number; v: number }, { u: number; v: number }, { u: number; v: number }]
  const [d0, d1, d2] = dst as [Pt2, Pt2, Pt2]
  const det = (s1.u - s0.u) * (s2.v - s0.v) - (s2.u - s0.u) * (s1.v - s0.v)
  if (!det) return
  const a = ((d1.x - d0.x) * (s2.v - s0.v) - (d2.x - d0.x) * (s1.v - s0.v)) / det
  const c = ((d2.x - d0.x) * (s1.u - s0.u) - (d1.x - d0.x) * (s2.u - s0.u)) / det
  const b = ((d1.y - d0.y) * (s2.v - s0.v) - (d2.y - d0.y) * (s1.v - s0.v)) / det
  const d = ((d2.y - d0.y) * (s1.u - s0.u) - (d1.y - d0.y) * (s2.u - s0.u)) / det
  const e = d0.x - a * s0.u - c * s0.v
  const f = d0.y - b * s0.u - d * s0.v
  context.save()
  // Grow the triangle a little so neighbours overlap and no hairline gaps show.
  const cx = (d0.x + d1.x + d2.x) / 3, cy = (d0.y + d1.y + d2.y) / 3
  const grow = (p: Pt2) => { const dx = p.x - cx, dy = p.y - cy, len = Math.hypot(dx, dy) || 1; return { x: p.x + (dx / len) * 0.6, y: p.y + (dy / len) * 0.6 } }
  const g = [grow(d0), grow(d1), grow(d2)]
  context.beginPath()
  context.moveTo(g[0]!.x, g[0]!.y); context.lineTo(g[1]!.x, g[1]!.y); context.lineTo(g[2]!.x, g[2]!.y); context.closePath()
  context.clip()
  context.transform(a, b, c, d, e, f)
  context.drawImage(image, 0, 0)
  context.restore()
}
type Pt2 = { x: number; y: number }

/** Draws the room with its painted surfaces at the photo's own size and returns a JPEG. */
export async function composeRoom(room: Pick<RoomImage, "image" | "surfaces">, assignments: Assignments, maxWidth = 1600): Promise<Blob> {
  const photo = await loadImage(room.image)
  const scale = Math.min(1, maxWidth / (photo.naturalWidth || maxWidth))
  const canvas = document.createElement("canvas")
  canvas.width = Math.round((photo.naturalWidth || 1600) * scale)
  canvas.height = Math.round((photo.naturalHeight || 1200) * scale)
  const context = canvas.getContext("2d")
  if (!context) throw new Error("This browser cannot draw the room design.")
  context.drawImage(photo, 0, 0, canvas.width, canvas.height)
  for (const surface of room.surfaces) {
    const assigned = assignments[surface.id]
    if (!assigned) continue
    const texture = await loadImage(assigned.imageUrl)
    const W = canvas.width, H = canvas.height
    // The design goes on its own layer first, is cut to the surface with a soft edge, then multiplied into the photo.
    const layer = document.createElement("canvas")
    layer.width = W; layer.height = H
    const draw = layer.getContext("2d")
    if (!draw) continue
    if (surface.plane) {
      drawOnPlane(draw, texture, surface.plane, surface.layout ?? {}, W, H)
    } else {
      draw.drawImage(texture, surface.x * W, surface.y * H, surface.w * W, surface.h * H)
    }
    const mask = document.createElement("canvas")
    mask.width = W; mask.height = H
    const cut = mask.getContext("2d")
    if (!cut) continue
    // The same softness as on screen (EDGE_FEATHER is measured on a 1000-pixel-wide photo).
    cut.filter = `blur(${(EDGE_FEATHER * W) / 1000}px)`
    cut.beginPath()
    for (const ring of [surfaceOutline(surface), ...(surface.holes ?? []).map(hole => smoothRing(hole))]) {
      ring.forEach((p, index) => (index ? cut.lineTo(p.x * W, p.y * H) : cut.moveTo(p.x * W, p.y * H)))
      cut.closePath()
    }
    cut.fill("evenodd")
    draw.globalCompositeOperation = "destination-in"
    draw.drawImage(mask, 0, 0)
    context.save()
    context.globalAlpha = TEXTURE_OPACITY
    context.globalCompositeOperation = "multiply"
    context.drawImage(layer, 0, 0)
    context.restore()
  }
  return new Promise((resolve, reject) => canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error("The room design could not be saved."))), "image/jpeg", 0.9))
}

/** Saves a blob as a download. */
export function downloadBlob(blob: Blob, fileName: string) {
  const link = document.createElement("a")
  link.href = URL.createObjectURL(blob)
  link.download = fileName
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
