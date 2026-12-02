/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_LOG_INGEST_URL?: string
  readonly VITE_APP_URL_END_USER?: string
  readonly VITE_APP_URL_SUPER_ADMIN?: string
  readonly VITE_APP_URL_CLIENT?: string
  readonly VITE_APP_URL_DEALER?: string
  readonly VITE_APP_URL_DESIGNER?: string
}
