/**
 * The visualizer's room photographs and the surfaces a design can be painted on, from the
 * client-approved storefront. Coordinates are fractions of the photo: the surface's box
 * (x, y, w, h) and its outline inside that box (clip). A concept preview only: colour,
 * scale and finish must be checked with a physical sample.
 */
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

export interface RoomType {
  id: string
  name: string
  icon: string
  images: RoomImage[]
}

const square: [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1]]

export const roomTypes: RoomType[] = [
  {
    id: "living-room", name: "Living room", icon: "Sofa", images: [
      { id: "supplied-living-room", name: "Sunlit living room", image: "./assets/interior.jpg", surfaces: [
        { id: "main", name: "wall", x: .27, y: .23, w: .30, h: .35, clip: [[0, 0], [1, .02], [1, 1], [0, .92]] },
        { id: "side-panel", name: "sideboard panel", x: .35, y: .55, w: .13, h: .08, clip: square },
      ] },
      { id: "neutral-living-room", name: "Soft neutral living room", image: "./assets/rooms/living-neutral.jpg", surfaces: [
        { id: "main", name: "wall panel", x: .475, y: .255, w: .095, h: .24, clip: square },
      ] },
    ],
  },
  {
    id: "bedroom", name: "Bedroom", icon: "BedDouble", images: [
      { id: "garden-bedroom", name: "Garden bedroom", image: "./assets/rooms/bedroom-suite.jpg", surfaces: [
        { id: "main", name: "wall panel", x: .65, y: .23, w: .12, h: .20, clip: square },
        { id: "bed-frame", name: "bed frame", x: .405, y: .765, w: .595, h: .15, clip: [[0, .35], [1, 0], [1, .56], [0, 1]] },
      ] },
      { id: "bedroom-corner", name: "Calm bedroom corner", image: "./assets/rooms/bedroom.jpg", surfaces: [
        { id: "main", name: "cabinet", x: .53, y: .60, w: .18, h: .20, clip: [[0, 0], [1, .04], [1, 1], [0, .91]] },
        { id: "drawer", name: "drawer front", x: .27, y: .55, w: .23, h: .09, clip: [[0, 0], [1, .06], [1, 1], [0, .92]] },
      ] },
      { id: "classic-bedroom", name: "Classic upholstered bedroom", image: "./assets/rooms/bedroom-neutral.jpg", surfaces: [
        { id: "main", name: "left cabinet door", x: .008, y: .445, w: .075, h: .235, clip: [[0, .045], [1, 0], [1, .95], [0, 1]] },
        { id: "right-door", name: "right cabinet door", x: .089, y: .435, w: .08, h: .23, clip: [[0, .025], [1, 0], [1, .93], [0, 1]] },
      ] },
    ],
  },
  {
    id: "kitchen", name: "Kitchen", icon: "CookingPot", images: [
      { id: "bright-kitchen", name: "Bright shaker kitchen", image: "./assets/rooms/kitchen.jpg", surfaces: [
        { id: "main", name: "cabinet", x: .28, y: .145, w: .095, h: .245, clip: [[0, 0], [1, .02], [1, .99], [0, .97]] },
        { id: "right-cabinet", name: "right cabinet", x: .84, y: .68, w: .13, h: .24, clip: [[0, 0], [1, .02], [1, 1], [0, .89]] },
      ] },
    ],
  },
  {
    id: "office", name: "Office", icon: "BriefcaseBusiness", images: [
      { id: "meeting-room", name: "Modern meeting room", image: "./assets/rooms/office.jpg", surfaces: [
        { id: "main", name: "wall", x: .65, y: .33, w: .065, h: .14, clip: square },
        { id: "cabinet", name: "storage panel", x: .51, y: .49, w: .12, h: .045, clip: square },
      ] },
    ],
  },
]

export const allRooms = roomTypes.flatMap(type => type.images)
export const roomById = (id: string | null | undefined) => allRooms.find(room => room.id === id) ?? allRooms[0]!
export const roomTypeOf = (room: RoomImage) => roomTypes.find(type => type.images.includes(room)) ?? roomTypes[0]!

/** Positions a texture over its surface, as the approved studio does. */
export const surfaceStyle = (surface: Surface) => ({
  left: `${surface.x * 100}%`,
  top: `${surface.y * 100}%`,
  width: `${surface.w * 100}%`,
  height: `${surface.h * 100}%`,
  clipPath: `polygon(${surface.clip.map(([x, y]) => `${x * 100}% ${y * 100}%`).join(",")})`,
})

/** One product (image and name) on each painted surface. */
export type Assignments = Record<string, { productId: string; name: string; imageUrl: string }>

/** A room design the customer saved (kept in this browser). */
export interface SavedVisual {
  id: string
  roomId: string
  assignments: Assignments
  savedAt: string
}

const VISUALS_KEY = "dk2-visuals"

export function readVisuals(): SavedVisual[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(VISUALS_KEY) ?? "[]")
    return Array.isArray(value) ? (value as SavedVisual[]) : []
  } catch {
    return []
  }
}

export function writeVisuals(visuals: SavedVisual[]) {
  localStorage.setItem(VISUALS_KEY, JSON.stringify(visuals.slice(-24)))
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.crossOrigin = "anonymous"
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error(`Could not load ${src}`))
    image.src = src
  })
}

/** Draws the room with its painted surfaces on a 1600x1200 canvas and returns a JPEG. */
export async function composeRoom(room: RoomImage, assignments: Assignments): Promise<Blob> {
  const canvas = document.createElement("canvas")
  canvas.width = 1600
  canvas.height = 1200
  const context = canvas.getContext("2d")
  if (!context) throw new Error("This browser cannot draw the room design.")
  context.drawImage(await loadImage(room.image), 0, 0, canvas.width, canvas.height)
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
    context.globalAlpha = 0.67
    context.globalCompositeOperation = "multiply"
    context.drawImage(texture, x, y, w, h)
    context.restore()
  }
  return new Promise((resolve, reject) => canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error("The room design could not be saved."))), "image/jpeg", 0.9))
}
