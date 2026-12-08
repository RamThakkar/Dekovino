import { startApp } from "@dekovino/app-shell"
import App from "./App"
import "./storefront.css"

// The customer storefront: anyone can browse; signing in (a code sent to the mobile number)
// is asked for only when the customer saves, orders or asks something.
startApp({ app: "end-user", env: import.meta.env, theme: { storageKey: "dk2-theme", defaultTheme: "light" } }, <App />)
