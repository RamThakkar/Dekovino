import { startApp } from "@dekovino/app-shell"
import App from "./App"
import "./index.css"

startApp(
  {
    app: "client",
    env: import.meta.env,
    theme: { storageKey: "dk-client-theme", defaultTheme: "light" },
    signIn: {
      title: "Dekovino Client",
      logoSrc: "./assets/logo.png",
      // Client company accounts only: the API still checks every request.
      canUse: (user) => user.permissions.includes("Client.Overview.View"),
    },
  },
  <App />,
)
