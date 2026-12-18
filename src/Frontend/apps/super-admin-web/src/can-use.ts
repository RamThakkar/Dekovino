/**
 * Who may open the Admin app: platform staff (they hold SuperAdmin.* permissions).
 * A designer, dealer or client account also holds some SuperAdmin.* permissions for the work
 * areas an administrator granted it, so those accounts are kept out by their own workspace
 * permission and must sign in to their own app. The API still authorizes every request.
 */
const OTHER_APPS = ["Designer.Workspace.View", "Dealer.Workspace.View", "Client.Overview.View"]

export function canUseAdmin(user: { permissions: readonly string[] }): boolean {
  return user.permissions.some(permission => permission.startsWith("SuperAdmin.")) && !user.permissions.some(permission => OTHER_APPS.includes(permission))
}
