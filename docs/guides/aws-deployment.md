# Deploying to AWS

The step-by-step runbook to put Dekovino on AWS: the infrastructure (Terraform), the
provider credentials (Razorpay, Gmail, MSG91 or Gupshup, WhatsApp), the first deploy and
every deploy after it. Region: **Mumbai (`ap-south-1`)**.

## Which setup

| | **Starter** (`starter`) | **ECS** (`dev`, `staging`, `production`) |
|---|---|---|
| For | going live on a small budget, until traffic grows | high traffic, no single point of failure |
| Runs on | one EC2 server (Docker): API, worker, Redis, web server | ECS Fargate behind a load balancer, ElastiCache, NAT, WAF |
| Database | RDS PostgreSQL `db.t4g.micro`, daily backups | RDS PostgreSQL, multi-AZ in production |
| Cost | **about $50-60 a month** | about $3,000-3,800 a month (production as configured) |
| Runbook | [Low-cost starter](#low-cost-starter-under-100-a-month) | [steps 1-7](#what-gets-created-ecs) below |

Both use the same code, the same database engine and the same secrets layout. Moving from
the starter to ECS later is a data move (restore the RDS snapshot into the new environment
and copy the S3 files), with no code change.

Everything works with **dummy credentials**: Terraform puts placeholders in the secrets, the
API starts and passes its checks, and payments and messages fail at send time until the real
values are in. Replace the placeholders (step 6) before anyone uses the site.

## What gets created (ECS)

| Part | AWS service | Notes |
|---|---|---|
| Network | VPC, 2 AZs, public and private subnets, NAT | databases and tasks have no public IP |
| API and worker | ECS Fargate behind an ALB (HTTPS), ECR images | API autoscaling on CPU; rolling deploys with automatic rollback |
| Protection | AWS WAF on the ALB | AWS managed rules, 3,000 requests / 5 min per IP, 100 / 5 min on sign-in and one-time codes |
| Database | RDS PostgreSQL 17 (encrypted, backups, multi-AZ in production; `db.t4g.micro` dev, `db.t4g.small` staging, `db.m7g.large` production) | password generated and kept by RDS |
| Cache | ElastiCache Valkey/Redis | TLS and an auth token |
| Files | S3 (private, KMS) + CloudFront for public files | uploads go straight to S3 with signed URLs |
| Web apps | one S3 bucket + CloudFront per app | Super Admin, Client, Designer, the storefront |
| Domain (optional) | Route 53 + ACM | `api.`, `admin.`, `client.`, `designer.`, `media.`, the storefront at the apex and `www.` |
| Secrets | Secrets Manager | `<prefix>/providers` (yours), `<prefix>/generated` (JWT key, Redis) |
| Monitoring | CloudWatch logs, alarms, dashboard, X-Ray | alarms email `alert_emails` |

`<prefix>` is `dekovino-<environment>`, for example `dekovino-production`.

## Before you start

- An AWS account, and the AWS CLI v2 signed in as an administrator for the setup steps.
- Terraform 1.9 or later, `jq`, Docker (only to build images by hand).
- A domain in **Route 53** (recommended; Razorpay's webhook and the apps need stable
  HTTPS addresses). Without one, see [Without a domain](#without-a-domain).
- From the client: Razorpay keys, the Gmail/Workspace account and app password, the MSG91
  (or Gupshup) account with **DLT-approved** sender ID and templates, the WhatsApp business
  number and approved templates. The [credential checklist](#credential-checklist) lists them.

## 1. State bucket (once per environment)

```bash
./scripts/aws/bootstrap-state.sh production ap-south-1
cp infra/environments/production/backend.hcl.example infra/environments/production/backend.hcl
```

## 2. Settings file

```bash
cd infra/environments/production
cp production.tfvars.example production.tfvars    # gitignored
```

Fill in `domain_name` and `hosted_zone_id` (Route 53 → Hosted zones → the zone's ID),
`alert_emails`, and `app_settings` (the non-secret provider settings: sender addresses,
SMS sender ID, DLT ids, MSG91 flow, WhatsApp number, admin contact). Each field is described
in [`infra/modules/app-config/variables.tf`](../../infra/modules/app-config/variables.tf).
Secrets do **not** go in this file.

## 3. Deploy role for GitHub (once per AWS account)

The deploy workflow signs in to AWS with GitHub's OIDC token, so no AWS keys are stored in
GitHub.

1. IAM → Identity providers → **Add provider**: OpenID Connect, URL
   `https://token.actions.githubusercontent.com`, audience `sts.amazonaws.com`.
2. IAM → Roles → **Create role** → Web identity → that provider, audience
   `sts.amazonaws.com`. Limit it to this repository with the trust condition:

   ```json
   "StringLike": { "token.actions.githubusercontent.com:sub": "repo:RamThakkar/Dekovino:environment:*" }
   ```

3. Permissions: the role runs Terraform for the whole stack, so give it
   `AdministratorAccess` to start with, or a scoped policy covering EC2/VPC, ECS, ECR, ELB,
   RDS, ElastiCache, S3, CloudFront, Route 53, ACM, WAF, KMS, Secrets Manager, IAM
   (roles and policies of the stack, `iam:PassRole`), CloudWatch, SNS, X-Ray and
   Application Auto Scaling.
4. In GitHub → Settings → **Environments**, create `dev`, `staging` and `production`
   (add required reviewers on `production`). In each:
   - variable `AWS_DEPLOY_ROLE_ARN`: the role's ARN;
   - variable `AWS_REGION`: `ap-south-1`;
   - secret `TFVARS`: the whole content of that environment's `<env>.tfvars`.

## 4. First deploy

GitHub → Actions → **Deploy to AWS** → Run workflow → pick the environment. The first run
takes 30-50 minutes (RDS and CloudFront are slow to create). It:

1. creates the container registries, builds the API and worker images and pushes them
   (tag = the commit SHA);
2. runs `terraform apply` (everything in the table above, with dummy secrets);
3. runs the **migration step**: the API image once with the command `migrate`, which
   applies every module's database migrations, creates the Hangfire database and the first
   Super Admin, then exits;
4. restarts the services, builds the four web apps against the API's URL, uploads them and
   clears the CloudFront cache;
5. checks `https://api.<domain>/health/ready`.

The run's summary and `terraform output` list the URLs (`api_url`, `app_urls`).

To run it from a laptop instead, the same steps are: `terraform init -backend-config=backend.hcl`,
push the images to ECR, `terraform apply -var-file=production.tfvars -var image_tag=<sha>`,
then `./scripts/aws/run-migration.sh production <api image> ap-south-1`.

## 5. First sign-in

Sign in at `https://admin.<domain>` with `app_settings.seed_admin_email` and the
`SeedAdminPassword` from the providers secret (dummy: `Change-Me-Now-2026!`, set the real one
in step 6 **before** the first deploy if you can). The first admin is created only once;
change the password from the account menu right away.

## 6. Real credentials

Terraform created `dekovino-<env>/providers` with placeholders. Put the real values in:

```bash
cp scripts/aws/provider-secrets.example.json provider-secrets.json   # gitignored
# edit provider-secrets.json (keys you leave out keep their current value)
./scripts/aws/set-provider-secrets.sh production provider-secrets.json ap-south-1
./scripts/aws/restart-services.sh production ap-south-1               # tasks read secrets at start
rm provider-secrets.json
```

| Key in the secret | Setting it fills | Where it comes from |
|---|---|---|
| `RazorpayKeyId`, `RazorpayKeySecret` | `Payments__Razorpay__KeyId`, `KeySecret` | Razorpay → Account & Settings → API keys |
| `RazorpayWebhookSecret` | `Payments__Razorpay__WebhookSecret` | the secret you type when adding the webhook (step 7) |
| `SmtpUserName`, `SmtpPassword` | `Messaging__Email__Smtp__UserName`, `Password` | the Google account and its 16-letter app password |
| `Msg91AuthKey` | `Messaging__Sms__Msg91__AuthKey` and `Messaging__WhatsApp__Msg91__AuthKey` | MSG91 → API → Auth key |
| `GupshupUserId`, `GupshupPassword` | `Messaging__Sms__Gupshup__UserId`, `Password` | only if SMS goes through Gupshup |
| `MetaWhatsAppAccessToken` | `Messaging__WhatsApp__AccessToken` | only if WhatsApp uses the Meta Cloud API |
| `SeedAdminPassword` | `IdentityTokens__SeedAdminPassword` | choose a long password |

Non-secret values (sender addresses, SMS sender ID and DLT ids, MSG91 flow, WhatsApp
number and namespace) are `app_settings` in the tfvars: change them there, update the
`TFVARS` secret in GitHub, and deploy again. Details of each provider:
[payments-and-messaging.md](payments-and-messaging.md).

## 7. Razorpay webhook and the go-live checks

1. Razorpay → Webhooks → add `https://api.<domain>/api/payments/webhook` with the webhook
   secret from step 6 and the events `payment.captured`, `payment.failed`,
   `refund.processed` (Test mode first, then Live with live keys).
2. Storefront: sign in with your mobile number (the code comes by SMS), order a design, let
   the client confirm it, pay with a [Razorpay test card](https://razorpay.com/docs/payments/payments/test-card-details/).
   The order turns **Payment done**; Super Admin → Payments shows it.
3. Super Admin → Notifications → **Log a request** to a client with an email: the delivery
   shows **Sent**. A failure shows the provider's reason (wrong app password, a template
   that doesn't match DLT, an unapproved WhatsApp template).
4. Check the CloudWatch dashboard `dekovino-<env>` and that the alert email subscription was
   confirmed (AWS sends a confirmation email to each `alert_emails` address).

## Every deploy after that

Merge to `main`, then run **Deploy to AWS** for `staging`, check it, then `production`. The
migration runs before the services roll, so the new code always finds its tables. A failed
deploy rolls back to the previous tasks on its own (ECS circuit breaker); a failed migration
stops the workflow before anything changes. To go back to an older version, run the
workflow from that commit (Actions → Run workflow → choose the branch or tag).

## Without a domain

Leave `domain_name` empty and give `certificate_arn`: an ACM certificate in `ap-south-1` for
a hostname you'll point at the ALB (`terraform output alb_dns_name`). The web apps then use
their `*.cloudfront.net` addresses (`terraform output app_urls`). Until the API has a real
hostname with a matching certificate, browsers reject the API's HTTPS; use this only for a
quick trial.

## Costs

The biggest items are the
NAT gateways (one in dev and staging, one per AZ in production), Fargate tasks and
ElastiCache. Price the sizes in `infra/environments/<env>/main.tf` with the
[AWS Pricing Calculator](https://calculator.aws/) for `ap-south-1` before the first apply;
RDS PostgreSQL has no licence cost (a `db.t4g.micro` is about $15-20 a month);
dev can be destroyed when not in use (`terraform destroy`, it has no deletion protection).

## Low-cost starter (under $100 a month)

New to AWS? Follow [deploy-staging-step-by-step.md](deploy-staging-step-by-step.md): every
click and command from an empty account to https://staging.dekovino.com.

Everything on **one EC2 server** plus a small **RDS PostgreSQL** database, for when the
budget matters more than high availability. Terraform: `infra/environments/starter`.
Deploys: the **Deploy starter to AWS** workflow.

### What runs where

| Part | Service | Notes |
|---|---|---|
| API, worker, Redis, web server | one EC2 `t3a.medium` (2 vCPU, 4 GB, Amazon Linux 2023) with Docker | fixed IP; only ports 80 and 443 are open; no SSH (Session Manager instead) |
| Web apps | Caddy on the server, one address | `/` storefront, `/admin/`, `/client/`, `/designer/`; the API at `/api` (same address, so no CORS) |
| HTTPS | Let's Encrypt, from Caddy | renewed by itself. Without a domain the address is `https://<ip-with-dashes>.sslip.io` |
| Database | RDS PostgreSQL 17 `db.t4g.micro`, 20 GB that grows to 100 GB | private (only the server can reach it), encrypted, 7 days of backups with point-in-time restore, deletion protection |
| Files | private S3 bucket + CloudFront for public files | uploads go straight to S3; product images and banners through CloudFront |
| Secrets | Secrets Manager | the same `dekovino-starter/providers` and `/generated` secrets as ECS; the database password is kept by RDS |
| Logs and alarms | CloudWatch | logs `/dekovino-starter/api`, `/worker`, `/web` (14 days); emails when the server or the database is in trouble; a failed hardware check moves the server to healthy hardware by itself |

Not included, to keep the cost down: NAT gateway, load balancer, ElastiCache, ECS, WAF,
X-Ray. Rate limiting, security headers and input checks are in the API itself, so they
still apply.

### Cost (Mumbai, on-demand, approximate)

| Item | Per month |
|---|---|
| EC2 `t3a.medium` (about $0.025 an hour) | $18 |
| RDS `db.t4g.micro` PostgreSQL (about $0.021 an hour) | $15 |
| Disks: server 30 GB, database 20 GB (gp3) | $5 |
| Public IPv4 address | $4 |
| CloudWatch logs and alarms | $2-5 |
| Secrets Manager (3 secrets) | $1 |
| S3, CloudFront, ECR, backups | $1-3 (CloudFront's first 1 TB a month is free) |
| **Total** | **about $50-60** |

Prices change: check them with the [AWS Pricing Calculator](https://calculator.aws/) before
the first apply. Data out of AWS is free up to 100 GB a month. When the server gets busy
(the CPU alarm), move to `t3a.large` (about $36) and `db.t4g.small` (about $30) by changing
`server_instance_type` and `db_instance_class` in the tfvars: still under $100. Past that,
move to the ECS setup.

### First deploy

1. **State bucket:** `./scripts/aws/bootstrap-state.sh starter ap-south-1`.
2. **Settings:** `cp infra/environments/starter/starter.tfvars.example starter.tfvars`.
   Fill in `acme_email`, `alert_emails` and `app_settings`. For the domain:
   - domain in Route 53: set `domain_name` and `hosted_zone_id`; the records are created;
   - domain elsewhere (GoDaddy, Hostinger, ...): set `domain_name` only, deploy once, then
     add A records for the domain and `www` pointing at the `server_ip` output;
   - no domain yet: leave both empty; the site is `https://<server-ip>.sslip.io`.
3. **GitHub:** the deploy role from [step 3](#3-deploy-role-for-github-once-per-aws-account)
   (it already allows every environment). Create the GitHub environment `starter` with the
   variable `AWS_DEPLOY_ROLE_ARN`, the variable `AWS_REGION` (`ap-south-1`) and the secret
   `TFVARS` (the whole `starter.tfvars`).
4. **Deploy:** Actions → **Deploy starter to AWS** → Run workflow. The first run takes about
   20 minutes (RDS is slow to create). It applies Terraform, builds and pushes the images,
   builds the web apps, then runs `deploy/starter/deploy.sh` on the server, which:
   - reads the settings and the secrets;
   - pulls the images;
   - runs the database migration (creates the tables and the first Super Admin);
   - starts the containers and waits for the API;
   - publishes the web apps.

   The run's summary shows the address.
5. **First sign-in:** `<site>/admin/` with `app_settings.seed_admin_email` and the
   `SeedAdminPassword` from the providers secret. Change the password right away.
6. **Real credentials:** as in [step 6](#6-real-credentials), with `starter`:
   `./scripts/aws/set-provider-secrets.sh starter provider-secrets.json ap-south-1`, then run
   the deploy workflow again (the server reads the secrets on every deploy).
7. **Razorpay webhook:** `<site>/api/payments/webhook`, then the go-live checks of
   [step 7](#7-razorpay-webhook-and-the-go-live-checks).

### Every deploy after that

Merge to `main`, then run **Deploy starter to AWS**. A failed migration stops the deploy
before anything changes, and the running version keeps serving. The site is down for
about 10-20 seconds while the containers restart. To go back, run the workflow from an
older commit.

### Day to day

- **Logs:** CloudWatch → Log groups → `/dekovino-starter/api` (and `/worker`, `/web`).
  Browser errors are in the API log (`ClientLog:` lines).
- **A shell on the server:** `aws ssm start-session --target <server_instance_id>`, then
  `cd /opt/dekovino && sudo docker compose ps` (or `logs api`).
- **Backups:** RDS keeps 7 days of automatic backups (restore to any minute). Uploaded files
  are versioned in S3 for 30 days. The server holds no data of its own: if it is lost,
  `terraform apply` and a deploy bring it back.
- **Updates:** Amazon Linux installs security updates daily. The Caddy and Valkey images
  update with each deploy. Database minor versions update in the Sunday maintenance window.

### Moving to ECS later

Create the `production` environment (steps 1-7), then move the data:
1. Restore the starter's latest RDS snapshot.
2. Copy the files with `aws s3 sync`.
3. Point the domain at the new setup.
4. Destroy the starter with `terraform destroy` (turn `deletion_protection` off first).

The code, the secrets layout and the database engine are the same.

## Credential checklist

| From the client | Used for | Where it goes |
|---|---|---|
| Domain in Route 53 (zone ID) | HTTPS addresses, certificates | tfvars `domain_name`, `hosted_zone_id` |
| Razorpay key id and secret (test, then live), KYC done | payments | providers secret |
| Gmail/Workspace sender address and app password | email | tfvars `email_from_address`; providers secret |
| MSG91 auth key, DLT sender ID, entity ID, OTP template id and flow id | SMS (sign-in codes) | tfvars `sms_*`, `msg91_flow_id`; providers secret |
| WhatsApp business number in MSG91, template namespace, approved templates | WhatsApp notices | tfvars `whatsapp_*`; providers secret (same MSG91 key) |
| Alert email addresses | alarms | tfvars `alert_emails` |

## Troubleshooting

- **Tasks keep restarting**: CloudWatch → Log groups → `/ecs/dekovino-<env>/api`. A missing
  or invalid setting stops the API at start with a message naming the setting.
- **Migration failed**: the workflow prints the log stream; fix and run the workflow again
  (applied migrations are skipped).
- **"The checkout signature is not valid"**: the Razorpay key secret doesn't match the key id.
- **No sign-in code arrives**: Super Admin can't see codes (they're never stored); check the
  API log for `MSG91:` errors. The DLT template must be the message text with `##var1##`
  for the code and `##var2##` for the minutes.
