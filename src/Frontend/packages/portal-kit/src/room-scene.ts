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
}

/** A surface from a hotspot: its outline, plus the angled plane and real size when the designer set them. */
export function surfaceFromHotspot(hotspot: HotspotLike): Surface {
  const surface = surfaceFromPoints(hotspot.id, hotspot.name, hotspot.points)
  if (hotspot.plane?.length === 4) {
    surface.plane = hotspot.plane.map(p => ({ x: p.x, y: p.y })) as Quad
    surface.layout = { widthCm: hotspot.realWidthCm ?? null, heightCm: hotspot.realHeightCm ?? null, textureWidthCm: hotspot.textureWidthCm ?? null, rotation: hotspot.textureRotation ?? 0 }
  }
  return surface
}

/** The outline of a surface as points on the whole photo. */
export const surfaceOutline = (surface: Surface): ScenePoint[] => surface.clip.map(([cx, cy]) => ({ x: surface.x + cx * surface.w, y: surface.y + cy * surface.h }))

/** Positions a texture over its surface (an absolutely positioned image). */
export const surfaceStyle = (surface: Surface) => ({
  left: `${surface.x * 100}%`,
  top: `${surface.y * 100}%`,
  width: `${surface.w * 100}%`,
  height: `${surface.h * 100}%`,
  clipPath: `polygon(${surface.clip.map(([x, y]) => `${x * 100}% ${y * 100}%`).join(",")})`,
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
    context.save()
    context.beginPath()
    if (surface.plane) {
      surfaceOutline(surface).forEach((p, index) => (index ? context.lineTo(p.x * canvas.width, p.y * canvas.height) : context.moveTo(p.x * canvas.width, p.y * canvas.height)))
    } else {
      const x = surface.x * canvas.width, y = surface.y * canvas.height, w = surface.w * canvas.width, h = surface.h * canvas.height
      surface.clip.forEach(([cx, cy], index) => (index ? context.lineTo(x + cx * w, y + cy * h) : context.moveTo(x + cx * w, y + cy * h)))
    }
    context.closePath()
    context.clip()
    context.globalAlpha = TEXTURE_OPACITY
    context.globalCompositeOperation = "multiply"
    if (surface.plane) {
      drawOnPlane(context, texture, surface.plane, surface.layout ?? {}, canvas.width, canvas.height)
    } else {
      const x = surface.x * canvas.width, y = surface.y * canvas.height, w = surface.w * canvas.width, h = surface.h * canvas.height
      context.drawImage(texture, x, y, w, h)
    }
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
