# Deploy Dekovino to AWS: staging.dekovino.com, step by step

This guide takes you from an empty AWS account to the working site at
**https://staging.dekovino.com**. Do the parts in order and tick each box. Every command can
be copied as it is; only the values marked `CHANGE-ME` are yours to fill in.

Plan for **about 3 hours** the first time. Most of it is waiting while AWS builds the
database. Nothing here costs money until Part D. After that the setup costs about
**$55-65 a month**, which your AWS credits cover.

---

## What you are building

```
                 staging.dekovino.com (DNS A record)
                              |
                              v
  Internet ──HTTPS──>  EC2 server (one Linux machine, fixed IP)
                       ├─ Caddy: HTTPS certificate (Let's Encrypt), the 4 web apps
                       ├─ API + Worker (.NET, Docker containers)
                       └─ Redis (cache)
                              |
                              v
                       RDS PostgreSQL (the database, private: only the server reaches it)

  S3 + CloudFront: uploaded files (images, catalogue PDFs)
  Secrets Manager: passwords and keys    CloudWatch: logs and alarms    ECR: Docker images
```

| AWS service | What it does here | About per month |
|---|---|---|
| **EC2** (t3a.medium, 30 GB disk) | Runs the website, the API and the background worker | $21 |
| **RDS** PostgreSQL (db.t4g.micro) | The database, with 7 days of automatic backups | $18 |
| **Elastic IP** | The server's fixed public address | $4 |
| **S3 + CloudFront** | Stores uploads and serves them fast | $1-5 |
| **Secrets Manager** | Keeps passwords out of the code | $1 |
| **CloudWatch + SNS** | Logs, and alarm emails when something is wrong | $2-5 |
| **ECR** | Stores the app's Docker images | $1 |

You never create these by hand. **Terraform** (code in `infra/environments/starter`)
describes all of them. A **GitHub Actions workflow** (`.github/workflows/deploy-starter.yml`)
runs Terraform, builds the app, and installs it on the server. Your job is the one-time
setup around it.

### Words you will meet

- **Region:** the AWS data centre. We use **ap-south-1 (Mumbai)** everywhere.
- **CloudShell:** a terminal inside the AWS console, already signed in to your account.
  Nothing to install.
- **IAM role:** a set of permissions that a service can "wear". GitHub wears the deploy role
  to change your AWS account. GitHub never holds an AWS password; this is called OIDC.
- **Terraform state:** Terraform's notes of what it built, kept in an S3 bucket.
- **DNS A record:** "this name → this IP address". It makes staging.dekovino.com point to
  the server.

---

## Before you start: have these ready

- [ ] Your **AWS account** (with the credits), and its root email and password.
- [ ] A **GitHub account**. Dad (the repo owner, `RamThakkar`) adds you in Part C.
- [ ] Access to the **DNS settings of dekovino.com**: the company where the domain is
      managed (GoDaddy, Hostinger, Cloudflare and so on). Dad knows where it is.
- [ ] The **Gmail app password** of `no-reply@dekovino.com` (16 letters, from Dad). It is
      needed in Part E. Never paste it into GitHub, a chat or a file in the repo.
- [ ] An email address **you read**, for alarms and the certificate notices.
- [ ] Optional: **Razorpay test keys** (Part E). The site works without them, but online
      payment shows an error until they are set.

---

## Part A: Make the AWS account safe (15 minutes)

1. Sign in at https://console.aws.amazon.com with the root email.
2. **Turn on MFA for root.** Click your name (top right) → **Security credentials** →
   **Assign MFA device** → Authenticator app. Scan the code with Google Authenticator or a
   similar app.
3. **Create your everyday admin user.** You'll use it instead of root from now on.
   1. Search the top bar for **IAM** → **Users** → **Create user**.
   2. Name it `yourname-admin` and tick **Provide user access to the AWS Management Console**.
   3. Choose a password. Untick "must create a new password".
   4. Permissions: **Attach policies directly** → tick **AdministratorAccess** → **Create user**.
   5. Copy the **console sign-in URL** shown. Sign out, sign in with that URL and the new
      user, and add MFA to this user too (IAM → Users → your user → Security credentials).
4. **Choose the region.** In the top bar, next to your name, choose **Asia Pacific (Mumbai)
   ap-south-1**. Check it is still Mumbai whenever you open the console.
5. **Set a budget alarm**, so a mistake can never surprise you:
   1. Search **Billing and Cost Management** → **Budgets** → **Create budget**.
   2. Use a template → **Monthly cost budget**, amount `100`, your email → **Create**.
6. **Check your credits.** Billing and Cost Management → **Credits**. Note the expiry date.

> Why: the root user can do anything, including closing the account. Everyday work with
> a separate user that has MFA is the standard safe practice.

---

## Part B: Two one-time AWS pieces in CloudShell (10 minutes)

Both commands below are pasted into **CloudShell**, a black terminal window inside the AWS
website. You don't install anything, and you don't paste them into GitHub.

**How to open and use CloudShell:**
1. Sign in to the AWS console, with the region set to **Mumbai** (top right).
2. In the top bar, next to the search box, click the small **`>_`** icon (hover: "CloudShell").
   Or type `CloudShell` in the search box and open it.
3. A black panel opens at the bottom of the page. The first time, wait about a minute until
   you see a line ending in **`$`**, for example `[cloudshell-user@ip-10-0-1-2 ~]$`.
4. Click inside the black panel.
5. **Copy** one whole grey command box from this guide (the copy icon at the box's top right
   on GitHub, or select everything and press Ctrl+C).
6. **Paste** into CloudShell with **Ctrl+Shift+V** (Mac: Cmd+V), or right-click → Paste.
   - If a **"Safe paste for multiline text"** window appears, click **Paste**.
7. Press **Enter** if it doesn't start by itself.
8. Wait until the **`$`** line appears again, then read the last lines.

Do B1 first and wait for it to finish, then B2. Both are done once only.

### B1. The Terraform state bucket

Paste this block and press Enter:

```bash
BUCKET=dekovino-tfstate-starter
aws s3api create-bucket --bucket "$BUCKET" --region ap-south-1 \
  --create-bucket-configuration LocationConstraint=ap-south-1
aws s3api put-bucket-versioning --bucket "$BUCKET" --versioning-configuration Status=Enabled
aws s3api put-bucket-encryption --bucket "$BUCKET" \
  --server-side-encryption-configuration '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"aws:kms"}}]}'
aws s3api put-public-access-block --bucket "$BUCKET" \
  --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
echo "State bucket ready: $BUCKET"
```

- [ ] It ends with `State bucket ready`. If it says **BucketAlreadyExists**, stop and tell
      Dad. S3 names are global, and the workflow expects exactly this name.

### B2. Let GitHub deploy into your account (the deploy role)

**What this does:** later, GitHub (not you) runs the deploy. It needs permission to create
things in your AWS account. This block creates that permission, a "role" named
`dekovino-github-deploy`, which only the Dekovino repository's deploy can use. You don't
change anything in it: copy the whole grey box below, paste it into the **same CloudShell
window** (as in steps 5-8 above), and press Enter.

```bash
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
aws iam create-open-id-connect-provider \
  --url https://token.actions.githubusercontent.com \
  --client-id-list sts.amazonaws.com \
  --thumbprint-list 6938fd4d98bab03faadb97b34396831e3780aea1
cat > trust.json <<EOF
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Principal": { "Federated": "arn:aws:iam::${ACCOUNT}:oidc-provider/token.actions.githubusercontent.com" },
    "Action": "sts:AssumeRoleWithWebIdentity",
    "Condition": {
      "StringEquals": { "token.actions.githubusercontent.com:aud": "sts.amazonaws.com" },
      "StringLike": { "token.actions.githubusercontent.com:sub": "repo:RamThakkar/Dekovino:environment:starter" }
    }
  }]
}
EOF
aws iam create-role --role-name dekovino-github-deploy --assume-role-policy-document file://trust.json \
  --description "GitHub Actions deploys Dekovino (starter)"
aws iam attach-role-policy --role-name dekovino-github-deploy --policy-arn arn:aws:iam::aws:policy/AdministratorAccess
echo "ROLE ARN: arn:aws:iam::${ACCOUNT}:role/dekovino-github-deploy"
```

**What you should see:** a few blocks of text in `{ }` (AWS's answers), and at the very end
one line like this:

```
ROLE ARN: arn:aws:iam::123456789012:role/dekovino-github-deploy
```

- [ ] Copy everything after `ROLE ARN: ` (from `arn:` to `deploy`) and keep it in a note.
      Dad needs it in Part C. It is not a secret; your 12-digit account number is in it.
- **"EntityAlreadyExists" for the OpenID Connect provider** is fine: it was made before.
  The rest still runs.
- **"EntityAlreadyExists" for the role** means B2 was already done. Get the ARN with:
  `aws iam get-role --role-name dekovino-github-deploy --query Role.Arn --output text`
- **Lost the ARN later?** The same command shows it again, or go to IAM → Roles →
  `dekovino-github-deploy` → "ARN" at the top.

> Why AdministratorAccess: Terraform creates many kinds of resources (network, server,
> database, buckets, roles). Only GitHub can use this role, and only from this repository's
> `starter` environment.

---

## Part C: GitHub settings (Dad does this, 10 minutes; sit together)

The repository belongs to Dad's personal account, so only he can change its settings
and secrets.

1. **Add you to the repo.** https://github.com/RamThakkar/Dekovino → **Settings** →
   **Collaborators** → **Add people** → your GitHub username. Accept the email invitation.
   Now you can run the deploy workflow.
2. **Create the environment.** Settings → **Environments** → **New environment** → name it
   exactly `starter` → **Configure environment**.
3. **Environment variables.** Click **Add environment variable** twice:

   | Name | Value |
   |---|---|
   | `AWS_DEPLOY_ROLE_ARN` | the ROLE ARN from Part B2 |
   | `AWS_REGION` | `ap-south-1` |

4. **Environment secret.** Click **Add environment secret**, name it `TFVARS`, and paste the
   block below with the `CHANGE-ME` values filled in.

```hcl
# Dekovino staging on the starter setup. Don't change product, environment or region.
product         = "dekovino"
environment     = "starter"
region          = "ap-south-1"
app_environment = "Staging" # Staging: the API's Swagger page is on and the test code below works

# First deploy without the domain (Part F adds it).
domain_name    = ""
hosted_zone_id = ""

acme_email   = "CHANGE-ME@example.com"   # Let's Encrypt writes here about the certificate
alert_emails = ["CHANGE-ME@example.com"] # alarm emails (confirm the AWS email once)

# Customers sign in with a code sent by SMS. Until SMS (MSG91 with DLT) is set up, every
# customer mobile uses this 6-digit code. Pick your own; staging only.
customer_test_otp = "CHANGE-ME-6-DIGITS"

# Optional: fill staging with the sample clients, brands, products, banners, catalogues,
# orders and their logins (all with this password). See docs/guides/staging-logins.md.
# sample_data_password = "CHANGE-ME-a-long-Staging-password-2026!"

server_instance_type = "t3a.medium"
db_instance_class    = "db.t4g.micro"

app_settings = {
  payments_provider    = "Razorpay"
  merchant_name        = "Dekovino"
  email_provider       = "Smtp"
  email_from_address   = "no-reply@dekovino.com"
  email_from_name      = "Dekovino"
  smtp_host            = "smtp.gmail.com"
  smtp_port            = 587
  sms_provider         = "Log" # SMS only written to the log until MSG91 is ready
  whatsapp_provider    = "Log" # same for WhatsApp
  admin_contact_email  = "CHANGE-ME@dekovino.com"
  admin_contact_mobile = "+91CHANGE-ME"
  seed_admin_email     = "CHANGE-ME@dekovino.com" # the first Super Admin's sign-in email
}
```

- [ ] Check every `CHANGE-ME` is replaced. The quotes stay; `+91` is followed by 10 digits.
- [ ] `seed_admin_email` is an address you can read. You'll sign in to `/admin/` with it.

> Why it's a secret: it isn't truly secret, but it's yours to change. The real passwords
> come later and go into AWS Secrets Manager, never into GitHub.

---

## Part D: The first deploy (about 25 minutes, mostly waiting)

The PRs with the latest features must be **merged into `main`** first (ask Dad).

1. GitHub → the repo → **Actions** → left list **Deploy starter to AWS** → **Run workflow** →
   branch `main` → **Run workflow**.
2. Click the run to watch it. The steps:

   | Step | What happens | Time |
   |---|---|---|
   | AWS credentials (OIDC) | GitHub wears the deploy role | seconds |
   | Terraform apply | Creates the network, server, database, buckets, secrets, alarms | 12-18 min (RDS is slow) |
   | Build and push images | Builds the API and worker Docker images and uploads them to ECR | 4-6 min |
   | Build and upload the web apps | Builds the four React apps into one site | 2-3 min |
   | Deploy on the server | Through Systems Manager: pulls the images, migrates the database (creates the tables and the first Super Admin), starts everything | 2-4 min |
   | Check the site | Calls `/health/ready` and the pages over HTTPS | 1-2 min |

3. When it's green, open the run's **Summary**. It shows a line like
   `Deployed … : https://13-234-56-78.sslip.io`. Open that address: the storefront appears.
   **sslip.io** is a free service that turns the IP into a name, so HTTPS works before the
   domain is ready.
4. Check your email for **AWS Notification - Subscription Confirmation** and click
   **Confirm subscription**, so alarms reach you.

- [ ] The storefront opens at the sslip.io address.
- [ ] `<that address>/admin/` shows the sign-in page.

If the run fails, open the red step and read the last 30 lines. See **Troubleshooting** at the
end. A run can always be started again: Terraform only builds what's missing.

---

## Part E: Put in the real passwords (10 minutes)

The first deploy put **dummy** values in the secret, so the site could start. Now replace
the ones you have:

1. AWS console (Mumbai) → search **Secrets Manager** → open `dekovino-starter/providers`.
2. **Retrieve secret value** → **Edit**. You get a key/value table. Change these keys:

   | Key | Value |
   |---|---|
   | `SmtpUserName` | `no-reply@dekovino.com` |
   | `SmtpPassword` | the 16-letter Gmail app password, **without spaces** |
   | `RazorpayKeyId` (optional) | Razorpay → Test mode → API Keys: starts with `rzp_test_` |
   | `RazorpayKeySecret` (optional) | the key secret shown with it |

   Leave every other key as it is. `SeedAdminPassword` was already used to create the first
   admin; changing it now does nothing (Part G changes the real password).
3. **Save**.
4. The server reads secrets on each deploy, so run **Deploy starter to AWS** again (Part D
   step 1). It's faster now: about 8 minutes.

Never put these values anywhere else: not in GitHub, not in a chat, not in a file in the repo.

---

## Part F: Point staging.dekovino.com at the server (20 minutes plus DNS time)

### F1. The server's IP

AWS console → **EC2** → left menu **Elastic IPs** → the address whose "Associated instance" is
`dekovino-starter-server`. It's also in the sslip.io name: `13-234-56-78` is `13.234.56.78`.
It never changes, even when the server is replaced.

### F2. Find where the DNS of dekovino.com is managed

In CloudShell run:

```bash
nslookup -type=NS dekovino.com
```

| The name servers contain | DNS is managed at |
|---|---|
| `domaincontrol.com` | GoDaddy |
| `dns-parking.com` or `hostinger` | Hostinger |
| `cloudflare.com` | Cloudflare |
| `awsdns` | Amazon Route 53 (maybe in Dad's account) |
| `googledomains.com` or `squarespacedns` | Squarespace (ex Google Domains) |

### F3. Add two A records there

Open that provider's **DNS** page for `dekovino.com` and add:

| Type | Name / Host | Value / Points to | TTL |
|---|---|---|---|
| A | `staging` | the Elastic IP, e.g. `13.234.56.78` | 600 (or the lowest offered) |
| A | `www.staging` | the same IP | 600 |

- **Don't touch any other record,** especially the **MX** records: they deliver the
  @dekovino.com email (Google Workspace).
- On **Cloudflare**, set both records to **DNS only** (grey cloud, not orange). Otherwise
  the certificate can't be issued.
- Some providers add the domain for you: type only `staging`, not `staging.dekovino.com`.

### F4. Wait until the name works

In CloudShell, repeat every few minutes until it prints your IP (usually 5-30 minutes,
rarely a few hours):

```bash
nslookup staging.dekovino.com
```

Don't go on until it shows the right IP. The next deploy needs it for the HTTPS
certificate.

### F5. Switch the site to the domain (Dad updates the secret)

1. Dad: Settings → Environments → `starter` → `TFVARS` → **Update**. Paste the same text,
   changing only:

   ```hcl
   domain_name    = "staging.dekovino.com"
   hosted_zone_id = ""
   ```

2. Run **Deploy starter to AWS** again.

   Terraform now:
   - writes the new address into the server's settings;
   - updates the API's allowed origin and token issuer;
   - updates the CORS rule on the uploads bucket.

   Caddy then gets the Let's Encrypt certificate for staging.dekovino.com by itself.
3. Open **https://staging.dekovino.com**. The padlock should show.

- [ ] https://staging.dekovino.com opens with a padlock.
- [ ] http://staging.dekovino.com and https://www.staging.dekovino.com both end up on the
      https address.

(Anyone signed in on the sslip.io address must sign in again. That's expected.)

---

## Part G: First sign-in and checks (20 minutes)

### G1. Replace the first admin's temporary password

The first Super Admin was created with the temporary password `Change-Me-Now-2026!`. Change
it at once. The admin app has no "change my password" screen yet, so use the API's Swagger
page. It's also a good look at how the apps talk to the API.

1. Open https://staging.dekovino.com/swagger.
2. Find **POST /api/auth/login** → **Try it out** → body:
   `{"email": "<seed_admin_email>", "password": "Change-Me-Now-2026!"}` → **Execute**.
   Copy the `accessToken` value from the response (the long text, without the quotes).
3. Click **Authorize** (top right) → paste the token → **Authorize** → **Close**.
4. Find **POST /api/auth/change-password** → **Try it out** → body:
   `{"currentPassword": "Change-Me-Now-2026!", "newPassword": "<a new password, at least 12 characters>"}`
   → **Execute**. A **200** response means it's changed.
5. Sign in at https://staging.dekovino.com/admin/ with the new password, and save it in a
   password manager.

### G2. Check the site

| Check | How | Expected |
|---|---|---|
| Storefront | https://staging.dekovino.com | Home page loads. It's empty: staging starts with no clients or products. |
| Super Admin | `/admin/` | Dashboard opens |
| Email works | Admin → Clients → **Onboard clients**: add a test client with **your own email** as its email | An email arrives from no-reply@dekovino.com (check Spam once) |
| File uploads | Admin → add a brand, a product with an image, and an e-catalogue PDF | The image shows; the PDF opens in the popup viewer |
| Client and designer apps | `/client/` and `/designer/` | Sign-in pages load |
| Customer sign-in | Storefront → sign in with any mobile → code = your `customer_test_otp` | Signed in |
| Payments (if Razorpay test keys are set) | Order → client confirms → pay with Razorpay's test card or UPI | Payment done, tax invoice appears |
| Health | https://staging.dekovino.com/health/ready | `"status": "Healthy"` |

If email lands in Spam, ask Dad to turn on **DKIM** for dekovino.com in the Google Workspace
admin console: Apps → Google Workspace → Gmail → Authenticate email. Then add the TXT
record it gives at the DNS provider.

---

## Every deploy after this

1. New work is merged into `main` (through a pull request).
2. Actions → **Deploy starter to AWS** → Run workflow → `main`.
3. About 8-10 minutes.
   - A failed database migration stops the deploy before anything changes, and the old
     version keeps running.
   - The site is down only for 10-20 seconds while the containers restart.
4. **To go back to an older version,** run the workflow from an older commit or branch.

Changing settings:
- **Passwords** → Secrets Manager (Part E), then deploy.
- **Anything in TFVARS** → Dad updates the secret, then deploy.

## Looking inside (useful and good to learn)

- **Logs:** CloudWatch → **Log groups** → `/dekovino-starter/api` (also `/worker`, `/web`).
  Use **Search log group** for words like `fail` or `Exception`.
- **A terminal on the server:**
  1. Go to EC2 → Instances → `dekovino-starter-server` → **Connect** → **Session Manager** →
     **Connect**. No SSH key is needed.
  2. Then run:

     ```bash
     cd /opt/dekovino
     sudo docker compose ps               # are api, worker, redis, web "running"?
     sudo docker compose logs --tail 100 api
     sudo docker compose logs --tail 100 web   # Caddy: certificate messages are here
     ```

- **The database:** RDS → Databases → `dekovino-starter-postgres`. It's private: only the
  server can reach it.
  - **Backups:** Maintenance & backups. Automatic backups are kept for 7 days, and you can
    restore to any minute.
  - **Password:** RDS keeps it in Secrets Manager.
- **Alarms:** CloudWatch → Alarms. They email you through SNS: the server failing its status
  checks (it's also restarted automatically), high CPU on the server or the database, and
  low database storage.

## Troubleshooting

| What you see | Why | Fix |
|---|---|---|
| `Could not assume role` / `Not authorized to perform sts:AssumeRoleWithWebIdentity` | Role ARN wrong, or the environment isn't named exactly `starter` | Check `AWS_DEPLOY_ROLE_ARN` (Part C3) and the environment name; redo B2 if needed |
| `Set the TFVARS secret of the starter environment` | The secret is missing or in the wrong place | It must be an **environment** secret of `starter`, named `TFVARS` |
| Terraform: `NoSuchBucket` / `S3 bucket does not exist` | Part B1 not done, or done in another region | Redo B1 in Mumbai |
| Terraform: `Invalid value for variable` | A typo in TFVARS | The message names the line; fix it in the secret |
| Terraform: `VcpuLimitExceeded` or `not supported for your account` | New accounts have low limits | Service Quotas → EC2 → "Running On-Demand Standard instances" → request 8 vCPUs; or AWS Support → create case. Run again after approval. |
| `The server is not reachable through SSM` | The server is still starting on the first run | Run the workflow again |
| `The deploy on the server ended with Failed` | The API didn't start | Read the log printed just above. Usually a setting or a secret (e.g. a line break pasted into a secret value). |
| `Check the site` fails after setting the domain | DNS doesn't point at the server yet, or Cloudflare proxy is on | Check F4 and the Cloudflare note, then run again |
| Site works but no email arrives | SMTP secret wrong | `SmtpUserName` is the full address, `SmtpPassword` is 16 letters without spaces; deploy again after a change; look for `Smtp` in the API log |
| Customer code doesn't work | `customer_test_otp` not set, or `app_environment` isn't `Staging` | Fix TFVARS, deploy again |

If you're stuck, copy the failing step's log (it holds no passwords) and share it.

## When staging becomes the live site (later)

- **Domain:** set `domain_name = "dekovino.com"` (records `@` and `www`).
- **Settings:** `app_environment = "Production"`, and `customer_test_otp` removed.
- **Real keys:** real SMS (MSG91) and live Razorpay keys in Secrets Manager.
- **Data:** a separate server for live is the safer choice. Ask before reusing this one,
  because staging data would become live data.

## Removing everything (only if you want to stop paying)

The database and image repositories are protected against accidental deletion. To remove
them all, do the following in CloudShell:

1. **Install the same Terraform version as the deploy.** Open a deploy run → "Run
   hashicorp/setup-terraform" step → it shows the version, for example `1.x.y`:

   ```bash
   V=1.x.y   # CHANGE-ME to that version
   curl -fsSLo tf.zip "https://releases.hashicorp.com/terraform/${V}/terraform_${V}_linux_amd64.zip"
   unzip -o tf.zip && mkdir -p ~/bin && mv terraform ~/bin/ && terraform version
   ```

2. **Get the code and the settings:**

   ```bash
   git clone https://github.com/RamThakkar/Dekovino.git && cd Dekovino/infra/environments/starter
   nano starter.tfvars   # paste the TFVARS text, add the line: deletion_protection = false
   terraform init -backend-config="bucket=dekovino-tfstate-starter" -backend-config="region=ap-south-1"
   terraform apply -var-file=starter.tfvars    # turns the protection off; type yes
   terraform destroy -var-file=starter.tfvars  # removes everything; type yes
   ```

   A final database snapshot is not kept when protection is off. Download anything you need
   first.
3. **Remove the DNS records** (`staging`, `www.staging`). Optionally delete the state bucket
   and the `dekovino-github-deploy` role.
