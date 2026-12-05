import type { DesignRequest } from "@dekovino/api-client"

/** What the designer sees for a request's state; "Ready to return" once the final image is attached. */
export function designStage(request: DesignRequest): string {
  switch (request.status) {
    case "New":
    case "Assigned":
      return "Assigned"
    case "InProgress":
      return request.isReadyToReturn ? "Ready to return" : "In progress"
    case "Delivered":
      return "Completed"
    case "Cancelled":
      return "Cancelled"
  }
}

export const isOpen = (request: DesignRequest) => request.status !== "Delivered" && request.status !== "Cancelled"
