import { startApp } from "@dekovino/app-shell"
import App from "./App"
import "./index.css"

// Runs on demo data until its screens are wired to the API (no sign-in yet).
startApp({ app: "end-user", env: import.meta.env, theme: { storageKey: "theme" } }, <App />)
