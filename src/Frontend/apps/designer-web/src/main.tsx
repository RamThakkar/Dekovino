import { ErrorBoundary } from "@/observability/ErrorBoundary"
import { registerGlobalErrorHandlers } from "@/observability/globalErrorHandlers"
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import App from "./App"
import "./index.css"

registerGlobalErrorHandlers()

createRoot(document.getElementById("root")!).render(<StrictMode><ErrorBoundary><App /></ErrorBoundary></StrictMode>)
