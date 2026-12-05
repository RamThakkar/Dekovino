import { startApp } from "@dekovino/app-shell"
import App from "./App"
import "./index.css"

// Runs on demo data until its screens are wired to the API (no sign-in yet).
startApp({ app: "client", env: import.meta.env, theme: { storageKey: "dk-client-company-demo-v1-theme", defaultTheme: "light" } }, <App />)
