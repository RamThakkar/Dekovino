// Serves the client's error pages (src/Frontend/error-pages) at /errors/ in `vite` and
// `vite preview`, the way the site build (scripts/build-demo-bundle.mjs) and the web server
// do on staging, so an app's error screen (a frame on /errors/<code>-<light|dark>.html) works
// while developing and in the end-to-end tests.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const folder = fileURLToPath(new URL('../../error-pages', import.meta.url));

function middleware(request, response, next) {
  const path = (request.url ?? '').split('?')[0] ?? '';
  if (!path.startsWith('/errors/')) return next();
  const file = normalize(join(folder, decodeURIComponent(path.slice('/errors/'.length))));
  if (!file.startsWith(folder + sep) || !existsSync(file) || !statSync(file).isFile()) return next();
  response.setHeader('Content-Type', file.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream');
  response.end(readFileSync(file));
}

/** @returns {import('vite').Plugin} */
export function serveErrorPages() {
  return {
    name: 'dekovino-error-pages',
    configureServer: (server) => { server.middlewares.use(middleware); },
    configurePreviewServer: (server) => { server.middlewares.use(middleware); },
  };
}
