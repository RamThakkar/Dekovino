# DEKOVINO in-house Designer workspace

Dedicated React 19 + Vite + TypeScript demo for the in-house Designer persona. The production build is written to `website/dist/designer` with relative asset paths.

## Demo sign-in

- Email: `designer@dekovino.demo`
- Password: `Design@123`

## Scope

The hash-routed workspace includes the authorized work desk, custom-design request handoff, product updates, banner maintenance, promotions and discounted ranges, Client maintenance, enquiry viewing and dashboard grants, Dealer maintenance, and order monitoring/nudges. User creation is intentionally unavailable and direct user-management routes show an access restriction.

## Local-only behavior

All data is fictional. Changes use the unique `dk-designer-workspace-v1` browser-local storage key. File controls retain filenames only. Sign-in, customer handoff, messages, password resets, emails, nudges, catalogue downloads and server failures are simulations; no production service, account or file is contacted.

Reset the sample scenario by deleting `dk-designer-workspace-v1` and reloading.

## Commands

```sh
npm run dev
npm run typecheck
npm run lint
npm run build
npm run preview
```

## Unresolved production dependencies

- Authentication, session expiry and permission re-check behavior
- Request assignment, acceptance criteria, revisions, SLA and interrupted-work persistence
- File storage, upload size/format policy, preview generation and failed-handoff retry semantics
- Notification eligibility, delivery channel, audit trail and partial failure behavior
- Designer inheritance of broader Admin permissions
- Client/Dealer account-creation conflict, credential delivery and password-reset service
- Dealer ID-proof privacy/retention, bulk add and renewal authority
- Promotion types beyond the workbook-confirmed fields and conflict handling
- Catalogue file service and download/share authorization
- Order escalation applicability/TAT; Designer cannot confirm quantity or delivery

The app deliberately labels or withholds controls where these rules are unresolved.
