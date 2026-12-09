# Documentation

| Group | File | Read it to |
|---|---|---|
| **Guides** | [`guides/getting-started.md`](guides/getting-started.md) | set up locally, run migrations, run the apps |
| | [`guides/project-structure.md`](guides/project-structure.md) | know where code goes and the dependency rules |
| | [`guides/testing-with-swagger.md`](guides/testing-with-swagger.md) | run the API with sample data and try every endpoint |
| | [`guides/windows-staging.md`](guides/windows-staging.md) | run the whole platform on one Windows machine (one deploy script), load test it, and see the DDoS protection |
| | [`guides/frontend-qa.md`](guides/frontend-qa.md) | see how the web apps share code, report errors to the server, and are tested |
| | [`guides/aws-deployment.md`](guides/aws-deployment.md) | deploy to AWS: the low-cost starter (one server + RDS, about $50-60 a month) or the ECS setup; state bucket, tfvars, GitHub deploy role, first deploy, real credentials, go-live checks |
| | [`guides/deploy-staging-step-by-step.md`](guides/deploy-staging-step-by-step.md) | first deploy for a newcomer: AWS account to https://staging.dekovino.com, every click and command |
| | [`guides/staging-logins.md`](guides/staging-logins.md) | load the sample data on staging, and every staging login (admin, clients, staff, designer, dealers, customers) |
| | [`guides/payments-and-messaging.md`](guides/payments-and-messaging.md) | switch on Razorpay, Gmail email, MSG91 or Gupshup SMS, and WhatsApp (MSG91 or Meta) |
| | [`guides/room-hotspots.md`](guides/room-hotspots.md) | custom designs: the designer marks hotspots, the customer tries designs in My rooms |
| **Architecture** | [`architecture/overview.md`](architecture/overview.md) | understand layers, patterns and cross-cutting concerns |
| | [`architecture/authentication.md`](architecture/authentication.md) | understand JWT, refresh tokens and the mobile contract |
| | [`architecture/observability.md`](architecture/observability.md) | find logs, traces, alarms, health probes and their settings |
| | [`architecture/file-storage.md`](architecture/file-storage.md) | upload, store and serve files (S3, CDN, presigned URLs) |
| | [`architecture/tax-invoices.md`](architecture/tax-invoices.md) | GST tax invoices: numbering, tax split, settings, what the CA must confirm |
| **Design** | [`design/client-ui-adoption.md`](design/client-ui-adoption.md) | see how the client's approved UI was brought in, what is demo data, and what is next |
| | [`design/DESIGN_SYSTEM.md`](design/DESIGN_SYSTEM.md) | the client's design rules |
| | [`design/ASSET_SOURCES.md`](design/ASSET_SOURCES.md), [`design/VERIFIED_CATALOGUE_SOURCES.md`](design/VERIFIED_CATALOGUE_SOURCES.md) | where images and catalogue content came from |
| | [`design/delivery-notes/`](design/delivery-notes) | the client's original change notes and per-app READMEs (history, kept verbatim) |
| **Reports** | [`reports/test-report.md`](reports/test-report.md) | the latest full test run: API, unit, browser, load and infrastructure checks |
| | [`reports/verification.md`](reports/verification.md) | the backend lock (v0.2.0): what was built and checked then |
| | [`reports/backend-audit.md`](reports/backend-audit.md) | backend findings and fix order for separate web apps and mobile |

Other READMEs: [`../README.md`](../README.md) (project overview), [`../infra/README.md`](../infra/README.md)
(Terraform), [`../src/Frontend/README.md`](../src/Frontend/README.md) (frontend workspace),
[`../tests/README.md`](../tests/README.md) (test layout).
