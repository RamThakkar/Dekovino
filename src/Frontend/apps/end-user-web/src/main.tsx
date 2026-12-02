import { ErrorBoundary } from "@/observability/ErrorBoundary"
import { registerGlobalErrorHandlers } from "@/observability/globalErrorHandlers"
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"

import "./index.css"
import App from "./App.tsx"
import { ThemeProvider } from "@/components/theme-provider.tsx"

registerGlobalErrorHandlers()

createRoot(document.getElementById("root")!).render(
  <StrictMode><ErrorBoundary>
    <ThemeProvider>
      <App />
    </ThemeProvider>
  </ErrorBoundary></StrictMode>
)
