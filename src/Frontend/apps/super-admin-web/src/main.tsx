import { startApp } from "@dekovino/app-shell"
import App from "./App"
import { canUseAdmin } from "./can-use"
import "./index.css"

startApp(
  {
    app: "super-admin",
    env: import.meta.env,
    theme: { storageKey: "dk-admin-theme", defaultTheme: "light" },
    signIn: {
      title: "Dekovino Admin",
      logoSrc: "./assets/logo.png",
      // Only platform staff (not designers, dealers or clients): the API still checks every request.
      canUse: canUseAdmin,
    },
  },
  <App />,
)
