# DEKOVINO customer journey UI preview

An isolated shadcn/Vite preview for **browse → product → enquiry/cart**. It uses the existing local DEKOVINO logo, material imagery, Lora/Nunito fonts, bundled Lucide SVG library, and shared `spaceIcons` renderer. The current `website/dist` application is unchanged.

Run from this directory:

```sh
npm install
npm run dev -- --host 127.0.0.1 --port 4175
```

Check with `npm run build`, `npm run lint`, and `NODE_PATH=/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules node tests/journey.cjs` when the Codex Playwright runtime is available.

The Greenlam AFX entries are source-linked range names, not orderable SKUs. Their repeated image is a collection preview, not an exact product photograph. The four supplied sample images remain brand-unassigned. Cart and enquiries are stored only in this browser; no dealer, payment, inventory, authentication, or production service is connected. This preview covers the focused journey, not the full existing site or role portals.
