import { useCustomerDesignRequests, useStoreProductsById, type DesignLook, type DesignRequest, type StoreProduct } from "@dekovino/api-client"
import { useApi, useSession } from "@dekovino/app-shell"
import { surfaceFromPoints, type Assignments, type RoomImage } from "@dekovino/portal-kit/room-scene"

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
      room: {
        id: myRoomId(request.id),
        name: request.title,
        image: request.referenceImageUrl!,
        surfaces: request.hotspots.map(hotspot => surfaceFromPoints(hotspot.id, hotspot.name, hotspot.points)),
      },
    }))
  return { rooms, pending: signedIn && designs.isPending }
}

/** Every design a returned room mentions: suggestions, picks and saved versions. */
export function roomProductIds(request: DesignRequest): string[] {
  return [
    ...request.hotspots.flatMap(hotspot => [...hotspot.suggestedProductIds, ...(hotspot.pickProductId ? [hotspot.pickProductId] : [])]),
    ...request.looks.flatMap(look => Object.values(look.assignments)),
  ]
}

export function useRoomProducts(requests: DesignRequest[]): Record<string, StoreProduct> {
  return useStoreProductsById(useApi().store, requests.flatMap(roomProductIds))
}

const toAssignment = (product: StoreProduct) => ({ productId: product.id, name: product.name, imageUrl: product.imageUrl })

/** The designer's pick on each hotspot. */
export function picksOf(request: DesignRequest, products: Record<string, StoreProduct>): Assignments {
  return Object.fromEntries(request.hotspots.flatMap(hotspot => {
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
