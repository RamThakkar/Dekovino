import { ErrorBoundary } from "@/observability/ErrorBoundary"
import { registerGlobalErrorHandlers } from "@/observability/globalErrorHandlers"
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { ThemeProvider } from "@/components/theme-provider"
import App from "./App"
import "./index.css"

registerGlobalErrorHandlers()

createRoot(document.getElementById("root")!).render(
  <StrictMode><ErrorBoundary>
    <ThemeProvider defaultTheme="light" storageKey="dk-client-company-demo-v1-theme">
      <App />
    </ThemeProvider>
  </ErrorBoundary></StrictMode>,
)
