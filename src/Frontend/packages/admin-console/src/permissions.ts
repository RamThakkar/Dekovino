import type { CurrentUser } from "@dekovino/api-client"

/** A platform area and the Super Admin permission names behind it (Permissions.SuperAdmin.*). */
export type Area = "Clients" | "Dealers" | "Brands" | "Categories" | "Products" | "Banners" | "Catalogues" | "PromoCodes" | "DiscountedRanges" | "Packages" | "Orders" | "Designs" | "Enquiries" | "Users" | "Designers" | "DashboardAccess" | "Pincodes" | "Payments" | "Notifications"
export type AreaAction = "View" | "Add" | "Edit"

/** Whether the user holds SuperAdmin.<area>.<action>. UX only: the API checks every request. */
export function can(user: CurrentUser | undefined, area: Area, action: AreaAction = "View"): boolean {
  return !!user?.permissions.includes(`SuperAdmin.${area}.${action}`)
}
