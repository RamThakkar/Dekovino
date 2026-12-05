export interface AppViteOptions {
  /** The app folder (import.meta.dirname in vite.config.ts). */
  dir: string;
  /** Dev server port. `vite preview` uses port + 1000. */
  port: number;
  /** Values from loadEnv(mode, dir, 'VITE_'); VITE_API_PROXY_TARGET sets where /api goes. */
  env?: Record<string, string | undefined>;
  /** Public base path. Default './' (works in the combined demo bundle). */
  base?: string;
}

interface ProxyTarget {
  target: string;
  changeOrigin: boolean;
  secure: boolean;
}

interface ServerSettings {
  port: number;
  strictPort: boolean;
  proxy: Record<string, ProxyTarget>;
}

export interface AppViteSettings {
  base: string;
  resolve: { dedupe: string[]; alias: Record<string, string> };
  server: ServerSettings;
  preview: ServerSettings;
  build: { outDir: string; emptyOutDir: boolean };
}

export function appViteSettings(options: AppViteOptions): AppViteSettings;
