import type { CurrentUser } from "@dekovino/api-client"
import type { ModuleId } from "./navigation"

export type ModuleAction = "view" | "add" | "edit"

const workspace = "Designer.Workspace.View"
const area = (name: string) => ({ view: `SuperAdmin.${name}.View`, add: `SuperAdmin.${name}.Add`, edit: `SuperAdmin.${name}.Edit` })

// What each screen needs. The designer's own screens need the Designer role; the shared
// consoles need the Super Admin permissions an admin grants through the designer's work
// areas (Access:DesignerWorkAreas). UX only: the API checks every request.
const needs: Record<ModuleId, Partial<Record<ModuleAction, string>>> = {
  overview: { view: workspace },
  designs: { view: workspace, edit: "Designer.Designs.Edit" },
  scenes: { view: "Designer.Scenes.Edit", edit: "Designer.Scenes.Edit" },
  notifications: { view: workspace },
  products: area("Products"),
  banners: area("Banners"),
  catalogues: area("Catalogues"),
  promotions: area("PromoCodes"),
  ranges: area("DiscountedRanges"),
  clients: area("Clients"),
  "onboard-clients": { view: "SuperAdmin.Clients.Add" },
  dealers: area("Dealers"),
  enquiries: area("Enquiries"),
  orders: area("Orders"),
  packages: area("Packages"),
}

/** Whether the signed-in user may open (or add, edit in) a screen. */
export function can(user: CurrentUser | undefined, module: ModuleId, action: ModuleAction = "view"): boolean {
  const permission = needs[module][action]
  return !!user && !!permission && user.permissions.includes(permission)
}
