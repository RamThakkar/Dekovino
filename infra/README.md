# Infrastructure (Terraform)

Reusable modules + per-environment compositions for the AWS platform.

## Layout

```
modules/
  network/             # VPC, public/private subnets, NAT, security groups
  data/                # RDS PostgreSQL (backups + PITR) + ElastiCache (Valkey, TLS + auth token)
  storage/             # Private S3 assets bucket + per-app frontend buckets
  ecs/                 # ECR, Fargate cluster, ALB, API + Worker services, IAM, autoscaling, WAF
  cdn/                 # CloudFront + OAC per frontend bucket (private origin, SPA routing)
  app-config/          # Secrets (provider credentials, JWT key, Redis) + shared app settings
  domain-certificates/ # ACM certificates for a Route 53 domain (ALB + CloudFront)
  domain-records/      # Route 53 records: api., the web apps, media.
  observability/       # SNS alert topic + CloudWatch alarms + dashboard
environments/
  dev/        # single-NAT, small sizing, destroyable
  staging/    # production-like topology, smaller instances, deletion protection
  production/ # HA: multi-AZ RDS, per-AZ NAT, 2-node cache, deletion protection, higher counts
  starter/    # low cost (about $50-60/month): one EC2 server with Docker + RDS PostgreSQL + S3
```

`starter` is separate: one EC2 server runs the API, the worker, Redis and Caddy (the web
apps and HTTPS) from `deploy/starter/`, next to a small RDS PostgreSQL. It has no NAT, ALB,
ElastiCache or ECS, and reuses only the `app-config` module, so its secrets have the same
names. It is deployed by `.github/workflows/deploy-starter.yml`. The runbook is the "Low-cost
starter" section of the deployment guide.

All three environments compose the same modules; they differ only in variable values
(sizing, HA, backup retention, CloudFront price class, WAF off in dev). CIDRs: dev
10.10/16, staging 10.20/16, production 10.30/16. The web apps are `super-admin`, `client`,
`designer` and `end-user` (the storefront); dealers use the mobile app.

**The deployment runbook is [`docs/guides/aws-deployment.md`](../docs/guides/aws-deployment.md)**
(state bucket, tfvars, the GitHub deploy role, first deploy, real credentials, go-live checks).

## Security posture

- **RDS and ElastiCache are private** (private subnets, no public IP). Only the
  ECS task security group may reach them (ports 5432 / 6379).
- **S3 buckets block all public access**; the assets bucket is SSE-KMS + versioned.
  Frontend buckets are served via CloudFront with Origin Access Control (private).
- **IAM is least-privilege**: separate execution vs task roles; the API task may
  only touch the assets bucket + KMS; the worker additionally gets RDS Describe
  for backup verification.
- **Secrets** live in Secrets Manager and are injected as container secrets at task
  start, never baked into images or task definitions. RDS generates and stores the
  database master password itself (`manage_master_user_password`), so Terraform
  never reads it. The tasks receive it as `Database__Password`, and the app adds it
  to every connection string. `<prefix>/generated` holds the JWT signing key and the
  Redis connection string (Terraform-generated). `<prefix>/providers` holds Razorpay,
  SMTP, MSG91/Gupshup and WhatsApp credentials and the first admin's password: created
  with dummy values, then set out of band (`scripts/aws/set-provider-secrets.sh`);
  Terraform never overwrites them.
- **WAF** on the ALB (managed common, bad-input and SQL-injection rules, per-IP rate
  limits, a tighter one on sign-in). **Redis** requires TLS and an auth token.
- **CORS**: the API allows exactly the CloudFront domains of the deployed frontends
  plus `extra_allowed_origins` (custom domains).
- **Worker** tasks run in their own security group with no ingress, so the Hangfire
  dashboard is unreachable from the network (it is only mapped in Development).
- **ECR** repos are immutable + scan-on-push + KMS-encrypted.

## Usage

Normally the **Deploy to AWS** workflow (`.github/workflows/deploy-aws.yml`) runs Terraform.
By hand:

```bash
./scripts/aws/bootstrap-state.sh dev                # once: the state bucket
cd infra/environments/dev
cp dev.tfvars.example dev.tfvars                    # domain, alert emails, app_settings
cp backend.hcl.example backend.hcl
terraform init -backend-config=backend.hcl
terraform plan  -var-file=dev.tfvars -var image_tag=<git sha pushed to ECR>
terraform apply -var-file=dev.tfvars -var image_tag=<git sha pushed to ECR>
```

> CI runs `terraform fmt -check` and `validate` on every pull request. The stack has not
> been applied to a real account yet; the first apply is step 4 of the runbook.

## Backups (§15)

RDS automated backups + PITR are enabled via `backup_retention_period` (14 days
default; 7 in dev). This is INDEPENDENT of the 10-day SQL audit retention and of
CloudWatch log retention. Restore testing is part of Stage 15.

## Observability (§12)

- CloudWatch log groups per service (JSON log lines) and Container Insights on the cluster.
- An ADOT collector sidecar in each task sends traces to X-Ray and metrics to
  CloudWatch (`otel_collector_image`, `otel_collector_config` in `modules/ecs`).
- Alarms to the SNS topic: ALB 5xx/latency, ECS running tasks, RDS CPU/storage,
  Redis CPU, and log-event alarms (refresh-token reuse, sign-in failures, lockouts,
  backup verification, failed jobs, error rate). Thresholds are variables of
  `modules/observability`.
- The worker verifies RDS backups daily (`Backup__DbInstanceIdentifier` is set from
  `module.data.rds_instance_id`).

Details: [`docs/architecture/observability.md`](../docs/architecture/observability.md).
