# DEKOVINO Dealer demo

Dedicated responsive Dealer workspace based on `docs/user-flows/dealer-user-story.md`. It covers the WhatsApp-link entry context, restricted mobile-number login, mandatory first-login password reset, assigned brand activation, pending Buy Order responses, post-payment fulfilment, delivery-today status, challan upload, completed orders and overdue notifications.

Use mobile `9000000000` and password `Demo@123` for the simulated login. All records are fictional and saved under `dk-dealer-demo-v2` in the current browser. Login, password validation, payment, customer contact release, messaging and file upload are local simulations; none reaches a server. The challan demo stores only the selected filename.

Run `npm run dev` from this directory for development. `npm run build` writes the static demo to `website/dist/dealer/`.
