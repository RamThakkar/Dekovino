import { startApp } from "@dekovino/app-shell"
import App from "./App"
import "./index.css"

startApp(
  {
    app: "dealer",
    env: import.meta.env,
    theme: { storageKey: "dk-dealer-theme", defaultTheme: "light" },
    signIn: {
      title: "Dekovino Dealer",
      logoSrc: "./assets/logo.png",
      // Dealers sign in with the mobile number the admin registered.
      identifier: "mobile",
      // Dealer accounts only: the API still checks every request.
      canUse: (user) => user.permissions.includes("Dealer.Workspace.View"),
    },
  },
  <App />,
)
