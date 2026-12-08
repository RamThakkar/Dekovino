# dekovino-end-user-web

The customer storefront, on the API. Anyone can browse; a code sent to the customer's mobile
number signs them in when they save, order, ask or book a custom design. The look is the
client-approved storefront design: its original CSS files are in `public/` (`customer.css`,
`design-system.css`, ...) and the screens reuse its markup and class names. Dev port **5177**.

| Command | Runs |
|---|---|
| `pnpm dev` | `vite` (port 5177) |
| `pnpm build` | `tsc -b && vite build` |
| `pnpm preview` | `vite preview` (port 6177) |
| `pnpm lint` | `eslint .` |
| `pnpm typecheck` | `tsc --noEmit` |

Copy `.env.example` to `.env.local` to point the `/api` proxy at another API.

The room visualizer is a client-side concept preview: the supplied room photos and their
surface outlines are in `src/rooms.ts`; any published product can be applied to a surface.
