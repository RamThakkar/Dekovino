import type { Assignments, RoomImage } from "@dekovino/portal-kit/room-scene"

export { composeRoom, surfaceStyle, type Assignments, type RoomImage, type Surface } from "@dekovino/portal-kit/room-scene"

/**
 * The visualizer's sample room photographs and the surfaces a design can be painted on, from the
 * client-approved storefront. Coordinates are fractions of the photo: the surface's box
 * (x, y, w, h) and its outline inside that box (clip). A concept preview only: colour,
 * scale and finish must be checked with a physical sample.
 */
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
