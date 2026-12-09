import { useCustomerDesignRequests, useStoreProductsById, useStoreScenes, type DesignLook, type DesignRequest, type Hotspot, type StoreProduct, type StoreScene } from "@dekovino/api-client"
import { useApi, useSession } from "@dekovino/app-shell"
import { surfaceFromPoints, type Assignments, type RoomImage } from "@dekovino/portal-kit/room-scene"
import { allRooms, roomTypes, type RoomType } from "./rooms"

/** A customer's own room photo the designer returned with hotspots. */
export interface MyRoom {
  room: RoomImage
  request: DesignRequest
}

export const myRoomId = (requestId: string) => `design-${requestId}`

/** The customer's returned rooms with hotspots, as visualizer rooms (newest first). */
export function useMyRooms() {
  const api = useApi()
  const signedIn = useSession().status === "signedIn"
  const designs = useCustomerDesignRequests(api.customer, signedIn)
  const rooms: MyRoom[] = (designs.data ?? [])
    .filter(request => request.status === "Delivered" && request.hotspots.length > 0 && request.referenceImageUrl)
    .map(request => ({
      request,
      room: toRoom(myRoomId(request.id), request.title, request.referenceImageUrl!, request.hotspots),
    }))
  return { rooms, pending: signedIn && designs.isPending }
}

/** The designs hotspots mention: suggestions and picks. */
export const hotspotProductIds = (hotspots: Hotspot[]): string[] =>
  hotspots.flatMap(hotspot => [...hotspot.suggestedProductIds, ...(hotspot.pickProductId ? [hotspot.pickProductId] : [])])

/** Every design a returned room mentions: suggestions, picks and saved versions. */
export function roomProductIds(request: DesignRequest): string[] {
  return [...hotspotProductIds(request.hotspots), ...request.looks.flatMap(look => Object.values(look.assignments))]
}

/** A sample room the designer published from the scene library (every visitor sees it). */
export interface SceneRoom {
  room: RoomImage
  scene: StoreScene
}

export const sceneRoomId = (sceneId: string) => `scene-${sceneId}`

const toRoom = (id: string, name: string, image: string, hotspots: Hotspot[]): RoomImage =>
  ({ id, name, image, surfaces: hotspots.map(hotspot => surfaceFromPoints(hotspot.id, hotspot.name, hotspot.points)) })

/** The published scenes as visualizer rooms (no sign-in needed). */
export function useSceneRooms() {
  const scenes = useStoreScenes(useApi().store)
  const rooms: SceneRoom[] = (scenes.data ?? []).filter(scene => scene.hotspots.length > 0)
    .map(scene => ({ scene, room: toRoom(sceneRoomId(scene.id), scene.name, scene.imageUrl, scene.hotspots) }))
  return { rooms, pending: scenes.isPending }
}

const typeIcons: [RegExp, string][] = [
  [/kitchen/i, "CookingPot"], [/bed/i, "BedDouble"], [/living|lounge|hall/i, "Sofa"], [/office|study|work/i, "BriefcaseBusiness"],
  [/bath|wash/i, "Bath"], [/dining/i, "UtensilsCrossed"], [/kid|child/i, "Baby"],
]
const iconFor = (name: string) => typeIcons.find(([pattern]) => pattern.test(name))?.[1] ?? "LayoutPanelTop"

/**
 * The visualizer's room types: the designer's published rooms first in their type (a new
 * type such as "Dining room" gets its own tab), then the built-in sample rooms.
 */
export function mergeRoomTypes(scenes: SceneRoom[]): RoomType[] {
  const types = roomTypes.map(type => ({ ...type, images: [...type.images] }))
  const added: RoomType[] = []
  for (const { scene, room } of scenes) {
    const name = scene.roomType.trim()
    const existing = [...added, ...types].find(type => type.name.toLowerCase() === name.toLowerCase())
    // Designer rooms go before the built-in ones, in the order they come (by type, then name).
    if (existing) existing.images.splice(existing.images.filter(image => image.id.startsWith("scene-")).length, 0, room)
    else added.push({ id: `type-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`, name, icon: iconFor(name), images: [room] })
  }
  const withScenes = types.filter(type => type.images.some(image => image.id.startsWith("scene-")))
  return [...withScenes, ...added, ...types.filter(type => !withScenes.includes(type))]
}

/** Finds any room by id: a published scene or a built-in sample room. */
export function useRoomLookup() {
  const { rooms, pending } = useSceneRooms()
  return {
    pending,
    find: (id: string | null | undefined): RoomImage | undefined =>
      rooms.find(item => item.room.id === id)?.room ?? allRooms.find(room => room.id === id),
  }
}

export function useRoomProducts(requests: DesignRequest[]): Record<string, StoreProduct> {
  return useStoreProductsById(useApi().store, requests.flatMap(roomProductIds))
}

const toAssignment = (product: StoreProduct) => ({ productId: product.id, name: product.name, imageUrl: product.imageUrl })

/** The designer's pick on each hotspot. */
export function picksOf(room: { hotspots: Hotspot[] }, products: Record<string, StoreProduct>): Assignments {
  return Object.fromEntries(room.hotspots.flatMap(hotspot => {
    const product = hotspot.pickProductId ? products[hotspot.pickProductId] : undefined
    return product ? [[hotspot.id, toAssignment(product)]] : []
  }))
}

/** A saved version's designs on each hotspot. */
export function lookAssignments(look: DesignLook, products: Record<string, StoreProduct>): Assignments {
  return Object.fromEntries(Object.entries(look.assignments).flatMap(([hotspot, id]) => {
    const product = products[id]
    return product ? [[hotspot, toAssignment(product)]] : []
  }))
}
