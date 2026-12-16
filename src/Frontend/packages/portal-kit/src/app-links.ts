/**
 * Addresses of the other apps (e.g. "Go to the Storefront" on the error pages).
 *
 * - Built apps (`pnpm build:demo`): the client's original relative links, which work
 *   when all four builds are served from ONE origin (/, /admin/, /client/, ...).
 * - Dev servers (`pnpm dev`): each app runs on its own port, so relative links would
 *   stay inside the current app. Point at each app's dev port instead.
 * - Independent deployments: set the VITE_APP_URL_* variables per app.
 */
const env = import.meta.env

const defaults = env.DEV
  ? {
      customer: "http://localhost:5177/",
      admin: "http://localhost:5173/",
      client: "http://localhost:5174/",
      designer: "http://localhost:5176/",
      dealer: "http://localhost:5178/",
    }
  : {
      customer: "../#home",
      admin: "../admin/",
      client: "../client/",
      designer: "../designer/",
      dealer: "../dealer/",
    }

export const appLinks = {
  customer: (env.VITE_APP_URL_END_USER as string | undefined) || defaults.customer,
  admin: (env.VITE_APP_URL_SUPER_ADMIN as string | undefined) || defaults.admin,
  designer: (env.VITE_APP_URL_DESIGNER as string | undefined) || defaults.designer,
  client: (env.VITE_APP_URL_CLIENT as string | undefined) || defaults.client,
  dealer: (env.VITE_APP_URL_DEALER as string | undefined) || defaults.dealer,
} as const
