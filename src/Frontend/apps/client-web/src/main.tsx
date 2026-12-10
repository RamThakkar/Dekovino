import { startApp } from "@dekovino/app-shell"
import App from "./App"
import { ClientSignIn } from "./sign-in"
import "./index.css"

startApp(
  {
    app: "client",
    env: import.meta.env,
    theme: { storageKey: "dk-client-theme", defaultTheme: "light" },
    signIn: {
      title: "Dekovino Client",
      logoSrc: "./assets/logo.png",
      SignInScreen: ClientSignIn,
      // Client company accounts only: the API still checks every request.
      canUse: (user) => user.permissions.includes("Client.Overview.View"),
    },
  },
  <App />,
)
