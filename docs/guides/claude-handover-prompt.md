# Handover prompt for Claude: Dekovino project

Copy everything below the line and paste it as your first message to Claude.

---

You are taking over work on my software project, **Dekovino**. Please read this whole message, then read the repository, before you change anything.

## About me and how I work

- I am not a programmer. Please explain things in simple, step-by-step instructions. My son runs the deployments.
- The approved design is the Vercel prototype at https://dekovino-1.vercel.app (Admin at `/admin/`). "Make our app match Vercel" is the main goal. When I send screenshots, red boxes mean our app and green boxes mean Vercel.
- Work this way every time:
  1. Make a new branch from `main` (`fix/<short-name>`, `feature/<short-name>` or `chore/<short-name>`). Never push to `main` directly.
  2. Make the change and run the checks (below).
  3. Push the branch and open a pull request into `main`.
  4. Wait for GitHub CI to pass (all jobs green).
  5. Merge the pull request (squash merge per CONTRIBUTING.md; earlier PRs used a normal merge, both are allowed).
  6. Then tell me to deploy (steps below).
- When I ask you not to run tests yet, don't. Fix things first, then check.
- Ask me before anything that deletes data or can't be undone.

## The project

- **Repository:** https://github.com/RamThakkar/Dekovino (public). Read `README.md`, `CONTRIBUTING.md`, `docs/guides/project-structure.md`, `docs/guides/getting-started.md` and `docs/architecture/` first.
- **What it is:** an enterprise marketplace for laminates and surfaces (doors, plywood, veneers…). Laminate companies ("clients") sell through dealers; customers browse, visualise designs in rooms, order, and buy custom design packages.
- **Backend:** .NET 10 modular monolith in `src/Backend`, PostgreSQL, EF Core. One API host (`src/Backend/Hosts/Dekovino.Api`) and a Worker. Modules in `src/Backend/Modules`: Access, Billing, Catalogue, Customers, Engagement, Marketing, Notifications, Ordering, Partners, Serviceability. Each module has Domain / Application / Infrastructure / Api / Contracts projects. Rules in CONTRIBUTING.md: modules never reference each other (they talk through `*.Contracts`), every endpoint has a permission policy and appears in Swagger, every endpoint has API test cases in `tests/Api`, schema changes need an EF Core migration, config goes through typed options.
- **Frontend:** pnpm + turbo monorepo in `src/Frontend`. React + Vite + TypeScript, TanStack Query, zod.
  - Apps (`src/Frontend/apps`): `super-admin-web` (Admin, served at `/admin/`), `client-web` (client portal, `/client/`), `designer-web` (designer portal, `/designer/`), `end-user-web` (the customer storefront, `/`).
  - Shared packages (`src/Frontend/packages`): `admin-console` (most admin screens, also reused by the designer app), `api-client` (typed API calls, zod schemas and hooks), `app-shell` (session, errors, `useListPage`, `useUnknownPage`), `portal-kit` (shared UI such as `Pagination`, `FeedbackTable`, `FileUpload`, `RecordActions`), `auth`, `config`, `testing`.
  - Tests: vitest unit tests next to the code (`*.test.tsx`), Playwright end-to-end tests in `src/Frontend/e2e/tests` (admin, client, customer, designer).
- **Other folders:** `infra/` (Terraform; `infra/environments/starter` is what staging uses), `deploy/starter/deploy.sh` (runs on the server), `.github/workflows` (`ci.yml`, `deploy-starter.yml` = staging deploy), `tests/Api` (Python API test suites), `docs/guides/` (staging logins, deployment, QA).

## Checks to run before opening a pull request

From `src/Frontend`: `pnpm typecheck && pnpm lint && pnpm build`, then `pnpm test` (vitest; 148 tests passed at the last merge). Backend changes: `dotnet build Dekovino.sln -c Release`. CI on GitHub also runs the backend end-to-end tests, the Admin app end-to-end (Playwright) tests, Docker image builds and Terraform validation. The end-to-end test `CUS-UI-007` is sometimes flaky; re-run the failed job once before investigating.

## Staging

- **URL:** https://staging.dekovino.com (Admin: `/admin/`). AWS "starter" setup: one EC2 server with Caddy, RDS PostgreSQL, S3 for files, Secrets Manager for secrets.
- **Deploy (my son does this):** GitHub → Actions → **Deploy starter to AWS** → Run workflow → leave **Reset staging data** empty → Run. After the green tick, open the site and press Ctrl+F5.
- Typing `RESET` in "Reset staging data" wipes both databases and the uploaded files, and reloads the sample data. Only do that if I ask.
- **Sample data:** staging loads the Vercel prototype's data (`SampleData:Set=prototype`, files under `src/Backend/Hosts/Dekovino.Api/Database/SampleData/prototype/`, built by `scripts/sample-data/build-prototype-data.mjs`). Development and CI use the smaller `sample-data.json`, because the tests depend on those accounts.
- **Logins:** see `docs/guides/staging-logins.md`. The admin password and the sample-data password live in AWS Secrets Manager (`dekovino-starter/...`); never put passwords in code or chat.
- **Email:** works through Gmail SMTP; the app password is in Secrets Manager `dekovino-starter/providers` (`SmtpUserName`, `SmtpPassword`). If mail lands in spam, SPF/DKIM still need setting up.
- **Payments:** Razorpay keys in the secret are still dummy values (test keys not added yet).

## What was done recently (merged into main)

- **PR #84:** split list/detail layout for six admin consoles, banner/promotion/notification/user/e-catalogue/payment screen fixes, prototype data loaded into staging (5 clients, 43 brands, 231 products, PDFs, room scenes).
- **PR #85:** deploy fix (`aws s3 sync --exact-timestamps`), which cured a blank `/admin/` page caused by a stale `index.html`.
- **PR #86 (latest, commit d23ba17):** admin parity round 2:
  - Products: Client → Category → Brand drill-down, surface-group chips, Search/Status/Surface group/Sort by, gallery/list view, **Import CSV** (`ProductLibrary.tsx`; columns `name, designCode, group, description, dimensions, finishes, quantity, status, image, thumbnail`; up to 50 rows; nothing is saved if any row is wrong).
  - Order detail: TAT, Payment, Dealer Mobile No., Brand Name, Current Order Status, and the Log client escalation / dealer follow-up / customer follow-up buttons (they log requests in Notifications).
  - Manage clients: Brand(s) column and field; More actions gained Log password reset request, Log login email request and Manage brands.
  - Brand Management client list shows a Brands count.
  - Payments: Custom design packages card with Manage prices, and a Subscriptions table.
  - User Management: the design's columns and a Permission Type field.
  - Every list's pager now matches the design ("1–6 of 6 · Per page 12/24/48 · Previous 1 Next"), with 12 rows per page by default.
  - The 404 page now clears when you move to a real page (admin, client and designer apps).
- PR #86 may not be deployed to staging yet; ask me.

## Open items (not done yet)

1. **Enquiries (Admin):** Vercel shows the enquiry read-only ("The client replies to this enquiry and updates its status."). Ours lets the admin answer and close it. I haven't decided which to keep; ask me.
2. **User ID (USR-001) for users:** needs a new database column, an EF Core migration and API changes.
3. **Client search by brand name** (Manage clients search "Name, ID or brand"): needs a backend change. Brands live in the Catalogue module and clients in Partners, so use a Contracts interface, not a direct reference.
4. **Branch `docs/manual-test-cases`** (pushed, no PR): `docs/testing/Dekovino-manual-test-cases.xlsx` with 139 manual test cases, built by `scripts/testing/build-manual-test-cases.py`. Not yet confirmed to open in Excel. Merge only if I want it.
5. **Dropdown hover colours:** I still owe a screenshot of an open dropdown on Vercel.
6. **Razorpay test keys** and **SPF/DKIM** for email.
7. The Vercel site is newer than the prototype code kept in the repository's history, so for any screen that differs, my screenshots are the reference.

## How to start

1. Read the repository and the docs listed above. Then tell me in a few plain sentences what you understood and what you would do first.
2. Wait for my next request (usually screenshots of differences from Vercel, or a bug).
