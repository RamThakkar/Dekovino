/**
 * A room photo with surfaces a design can be painted on: shared by the designer's hotspot
 * editor and the customer's visualizer, so both show a room exactly the same way.
 * Coordinates are fractions of the photo (0 to 1). A surface is its box (x, y, w, h) and
 * its outline inside that box (clip).
 */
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
    const x = surface.x * canvas.width, y = surface.y * canvas.height, w = surface.w * canvas.width, h = surface.h * canvas.height
    context.save()
    context.beginPath()
    surface.clip.forEach(([cx, cy], index) => (index ? context.lineTo(x + cx * w, y + cy * h) : context.moveTo(x + cx * w, y + cy * h)))
    context.closePath()
    context.clip()
    context.globalAlpha = TEXTURE_OPACITY
    context.globalCompositeOperation = "multiply"
    context.drawImage(texture, x, y, w, h)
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
