import { appViteSettings } from "@dekovino/config/vite"
import { serveErrorPages } from "@dekovino/config/vite-error-pages"
import react from "@vitejs/plugin-react"
import { defineConfig, loadEnv } from "vite"

// Shared settings (paths, /api proxy, ports): packages/config/vite-app.js.
export default defineConfig(({ mode }) => ({
  plugins: [react(), serveErrorPages()],
  ...appViteSettings({ dir: import.meta.dirname, port: 5177, env: loadEnv(mode, import.meta.dirname, "VITE_"), base: "./" }),
}))
