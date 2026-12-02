/**
 * Targets for the demo "View as" persona switcher.
 *
 * Defaults are the client's original relative links, which only work when all
 * five builds are served from ONE origin in a combined layout (see
 * `pnpm build:demo`). When the apps are deployed independently (separate
 * CloudFront distributions), set the VITE_APP_URL_* variables per app.
 */
const env = import.meta.env

export const appLinks = {
  customer: (env.VITE_APP_URL_END_USER as string | undefined) || "../index.html#home",
  admin: (env.VITE_APP_URL_SUPER_ADMIN as string | undefined) || "../admin/",
  designer: (env.VITE_APP_URL_DESIGNER as string | undefined) || "../designer/",
  client: (env.VITE_APP_URL_CLIENT as string | undefined) || "../client/",
  dealer: (env.VITE_APP_URL_DEALER as string | undefined) || "../dealer/",
} as const
