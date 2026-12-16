import { startApp } from "@dekovino/app-shell"
import App from "./App"
import { DealerSignIn } from "./sign-in"
import "./index.css"

startApp(
  {
    app: "dealer",
    env: import.meta.env,
    theme: { storageKey: "dk-dealer-theme", defaultTheme: "light" },
    signIn: {
      title: "Dekovino Dealer",
      logoSrc: "./assets/logo.png",
      // Dealers sign in with their mobile number; the shared screens also handle the first-login "Set a new password".
      identifier: "mobile",
      SignInScreen: DealerSignIn,
      canUse: (user) => user.permissions.includes("Dealer.Workspace.View"),
    },
  },
  <App />,
)
