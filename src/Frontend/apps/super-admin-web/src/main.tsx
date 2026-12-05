import { startApp } from "@dekovino/app-shell"
import App from "./App"
import "./index.css"

startApp(
  {
    app: "super-admin",
    env: import.meta.env,
    theme: { storageKey: "dk-admin-theme", defaultTheme: "light" },
    signIn: {
      title: "Dekovino Admin",
      logoSrc: "./assets/logo.png",
      // Only platform staff: the API still checks every request.
      canUse: (user) => user.permissions.some((permission) => permission.startsWith("SuperAdmin.")),
    },
  },
  <App />,
)
