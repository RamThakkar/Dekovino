import { startApp } from "@dekovino/app-shell"
import App from "./App"
import "./index.css"

// Runs on demo data until its screens are wired to the API (no sign-in yet).
startApp({ app: "dealer", env: import.meta.env, theme: { storageKey: "dk-dealer-theme", defaultTheme: "light" } }, <App />)
