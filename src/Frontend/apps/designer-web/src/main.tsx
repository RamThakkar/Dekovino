import { startApp } from "@dekovino/app-shell"
import App from "./App"
import "./index.css"

startApp(
  {
    app: "designer",
    env: import.meta.env,
    signIn: {
      title: "Dekovino Designer",
      logoSrc: "./assets/logo.png",
      // In-house designers only: the API still checks every request.
      canUse: (user) => user.permissions.includes("Designer.Workspace.View"),
    },
  },
  <App />,
)
