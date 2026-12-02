import { resolve } from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": resolve(import.meta.dirname, "./src"),
    },
  },
  server: {
    port: 5177,
    // Dev only: forward API calls to the .NET host (used from phase 2 on).
    proxy: { "/api": { target: "https://localhost:7443", changeOrigin: true, secure: false } },
  },
})
