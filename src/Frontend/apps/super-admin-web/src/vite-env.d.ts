/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string
  readonly VITE_API_PROXY_TARGET?: string
  readonly VITE_RELEASE?: string
  readonly VITE_CONSOLE_LOG_LEVEL?: string
  readonly VITE_SERVER_LOG_LEVEL?: string
  readonly VITE_APP_URL_END_USER?: string
  readonly VITE_APP_URL_SUPER_ADMIN?: string
  readonly VITE_APP_URL_CLIENT?: string
  readonly VITE_APP_URL_DEALER?: string
  readonly VITE_APP_URL_DESIGNER?: string
}
