# DEKOVINO Client (Company representative) demo

Dedicated responsive Client workspace based on `docs/user-flows/client-company-user-flow.md`. It covers sign-in and password recovery, an own-company dashboard, Dealer activation monitoring and reminders, assigned enquiry responses, Dealer-order monitoring and reminders, direct-order confirmation/payment/fulfilment, and brand-verification notices.

## Demo access

- Email: `priya@royalelaminates.example`
- Password: `Client@123`
- Use **Explore ready workspace** on the sign-in screen to skip directly to populated fictional data.

All data is fictional and stored only in the current browser under `dk-client-company-demo-v1`. Authentication, password recovery, reminders, Customer notifications, payment, uploads, verification routing, and fulfilment updates are explicit local simulations. No account, message, payment, upload, or delivery event reaches a server. The sample workspace is scoped to Royale Laminates Pvt. Ltd. and its assigned brands; records for other companies are filtered before rendering.

## Run and verify

```sh
npm install
npm run dev
npm run typecheck
npm run lint
npm run build
npm test
```

The production build is written to `website/dist/client/` with a relative `./` base.

## Production dependencies still unresolved

The source flow does not define the staff-user model, password-reset channel, Dealer reminder delivery, enquiry status transitions and Customer notification, Dealer-order TAT, direct-order quantity negotiation, payment modes/COD/proof, fulfilment transitions, brand-verification evidence/expiry/decision owner, audit history, or deep-link/profile behavior. This demo labels those boundaries and uses conservative sample transitions without treating them as approved business rules.
