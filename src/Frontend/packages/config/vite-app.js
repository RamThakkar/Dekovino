// Vite settings every web app shares. Each app's vite.config.ts adds only its plugins and port.
// Plain JavaScript so Node can load it while Vite reads the config.

// The API's https launch profile (docs/guides/getting-started.md). Over plain http it would
// redirect to https; CI and local-check.ps1 set VITE_API_PROXY_TARGET to its http address.
const DEFAULT_API_TARGET = 'https://localhost:7443';

/**
 * @param {import('./vite-app').AppViteOptions} options
 * @returns {import('./vite-app').AppViteSettings}
 */
export function appViteSettings({ dir, port, env = {}, base = './' }) {
  // /api goes to the .NET API, so the browser sees one origin (no CORS) in dev and preview.
  const proxy = {
    '/api': {
      target: env.VITE_API_PROXY_TARGET || DEFAULT_API_TARGET,
      changeOrigin: true,
      secure: false,
    },
  };

  return {
    base,
    resolve: { dedupe: ['react', 'react-dom'], alias: { '@': `${dir}/src` } },
    server: { port, strictPort: true, proxy },
    preview: { port: port + 1000, strictPort: true, proxy },
    build: { outDir: 'dist', emptyOutDir: true },
  };
}
