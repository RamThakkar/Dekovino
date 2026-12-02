import { resolve } from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss()],
  resolve: { dedupe: ["react", "react-dom"], alias: { "@": resolve(import.meta.dirname, "./src") } },
  server: {
    port: 5173,
    // Dev only: forward API calls to the .NET host (used from phase 2 on).
    proxy: { "/api": { target: "https://localhost:7443", changeOrigin: true, secure: false } },
  },
  build: { outDir: "dist", emptyOutDir: true },
})
