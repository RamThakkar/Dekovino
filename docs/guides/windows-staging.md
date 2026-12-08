# Staging server on one Windows machine

The whole platform (API, Worker, all web apps, database, file storage) on one Windows
machine, with no cloud services. You install the software once, by hand. After that,
one file deploys and starts everything, and you run the same file for every update.

**What runs where:**
- The web apps are served by Caddy at `https://<this machine>/`, with HTTPS from Caddy's
  own certificate (no domain or internet needed).
- The API and the Worker listen on this machine only (127.0.0.1); every outside request
  comes through Caddy.
- PostgreSQL holds the data. Uploaded files are kept in `C:\DekovinoStaging\data\files`.
- All three start with Windows as services (`DekovinoApi`, `DekovinoWorker`, `DekovinoWeb`)
  and restart by themselves if they stop.

**Stand-ins for services you don't have yet:**
- **Email, SMS, WhatsApp and push:** messages are written to the log
  (`C:\DekovinoStaging\logs\worker.log`) instead of being sent.
- **Customer sign-in code:** always `123456`.
- **Payments:** simulated; no money moves.

These are blocked in Production: the API refuses to start there with any of them.

## One-time setup (about 45 minutes)

Use Windows 10 or 11, or Windows Server 2019 or later, with 8 GB of memory or more. Sign
in with an account that is an administrator. Open **PowerShell as administrator** (Start,
type PowerShell, right-click, **Run as administrator**) and run these one at a time:

1. **Developer tools:**
   ```powershell
   winget install --id Git.Git -e
   winget install --id Microsoft.DotNet.SDK.10 -e
   winget install --id OpenJS.NodeJS.LTS -e
   ```
2. **Web server and load-test tool:**
   ```powershell
   winget install --id CaddyServer.Caddy -e
   winget install k6 --source winget
   ```
3. **Service manager (NSSM), through Chocolatey.** Don't use `winget install NSSM.NSSM`:
   winget downloads it from nssm.cc, which is often down, so the install fails.
   Chocolatey keeps its own copy:
   1. Install Chocolatey (one line):
      ```powershell
      Set-ExecutionPolicy Bypass -Scope Process -Force; [System.Net.ServicePointManager]::SecurityProtocol = 3072; iex ((New-Object System.Net.WebClient).DownloadString('https://community.chocolatey.org/install.ps1'))
      ```
   2. Close PowerShell and open a new one as administrator.
   3. Install NSSM and check it works (it prints a version such as `NSSM 2.24`):
      ```powershell
      choco install nssm -y
      nssm version
      ```
4. **PostgreSQL** (free). Choose a password for its `postgres` account and keep it; the
   first deploy asks for it once:
   ```powershell
   choco install postgresql17 -y --params "/Password:<choose a password>"
   ```
   Or use the installer from https://www.postgresql.org/download/windows/ (keep the
   defaults, port 5432; you set the password during the install). PostgreSQL then runs
   as a Windows service and starts with Windows.
5. **Close PowerShell and open a new one as administrator**, so it sees the new tools. Then:
   ```powershell
   npm install -g pnpm@9
   Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
   ```
6. **Get the code** (sign in to GitHub when asked):
   ```powershell
   cd C:\
   git clone https://github.com/RamThakkar/Dekovino.git
   ```
   The code is in `C:\Dekovino`. The running copy goes to `C:\DekovinoStaging`, which
   the script creates and locks down; keep the two apart.

## Deploy (first time and every update)

```powershell
C:\Dekovino\deploy\windows\deploy-staging.ps1
```

The script asks for administrator rights if it doesn't have them. It takes about 10
minutes the first time (5 on later runs). When it finishes it shows:

- the addresses: `https://<computer name>/` (customer site), `/admin/`, `/client/`,
  `/designer/` and `/swagger` (the API);
- the admin sign-in (`admin@dekovino.local` and a generated password) and the sample
  accounts' password.

**The first run asks for the `postgres` password (from setup step 4), creates the
other passwords and shows them. Write them down.** They are kept in
`C:\DekovinoStaging\config\secrets.json`, which only administrators can open, and every later run
reuses them. The app uses its own database account (`dekovino`), not `postgres`. The first run also loads the sample data (clients, dealers, products).

**To update:** run the same file again. It gets the latest code (`git pull`, when you
have no local changes), builds, and restarts the services. The site is down for about a
minute while the services restart. Data and uploaded files are kept.

### Options

| Option | Does |
|---|---|
| `-SiteAddress https://192.168.1.20` | Serve on this address (an IP or a name other devices use). Saved for later runs. Default `https://<computer name>`. If another program holds port 443, add a port: `https://192.168.1.20:8443`. |
| `-PostgresPassword '<password>'` | The `postgres` account's password, so the first run doesn't ask. Also use it if the password changes. Saved in `secrets.json`. |
| `-PostgresHost db.example.local -PostgresPort 5433` | PostgreSQL on another machine or port. Default `localhost`, `5432`. Saved for later runs. |
| `-NoPull` | Deploy the code as it is, without `git pull`. |
| `-SkipBuild` | Restart with the last build (about a minute). |
| `-LoadTestMode` | No rate limits for this machine's own addresses (for a capacity test, below). Other devices are still limited. |
| `-NoFirewall` | Don't open the HTTPS port in the Windows firewall. |

## Opening it from other devices

1. Run the script with `-SiteAddress https://<this machine's IP>` (`ipconfig` shows it).
   The script opens the HTTPS port (443) for private and domain networks. Type the
   address with `https://`: there is no plain-HTTP redirect.
2. On each device, install `C:\DekovinoStaging\dekovino-staging-root.crt` as a trusted root
   certificate. On Windows, double-click it, **Install Certificate**, **Local Machine**,
   **Trusted Root Certification Authorities**. Without it the browser warns that the site
   isn't secure.
3. Firefox uses its own certificate list: import the file under Settings, Privacy &
   Security, Certificates, or allow `security.enterprise_roots.enabled`.

## Logs and troubleshooting

All logs are in `C:\DekovinoStaging\logs`. Each service start begins a new file; older ones are
kept with a date in the name.

| File | What |
|---|---|
| `api.log` | The API, including browser errors (`ClientLog:` lines) |
| `worker.log` | Background jobs and every message that would have been sent |
| `caddy.log`, `access.log` | The web server and every request |
| `web.log` | Caddy's start-up output |

| Problem | Fix |
|---|---|
| `winget install NSSM.NSSM` fails | nssm.cc is down. Install it through Chocolatey instead (one-time setup, step 3). |
| `nssm is not installed` when deploying | Open a new PowerShell after installing NSSM, so it sees the new tool. Check with `nssm version`. |
| "X is not installed" | Install it (the message gives the command), open a new PowerShell, run again. |
| "PostgreSQL is not installed" | Install it (one-time setup, step 4), open a new PowerShell, run again. |
| "Could not set up PostgreSQL" | Check the `postgresql-x64-17` service is running in `services.msc`. If the message says `password authentication failed`, run again with `-PostgresPassword '<the right password>'`. |
| The API doesn't start | Read the end of `api.log`. Then run the script again. |
| The browser says the site isn't secure | Install the root certificate (above), restart the browser. |
| `/health/ready` says Degraded | Normal here: there is no Redis cache. Optional: install Memurai (a Redis for Windows), and the cache is used automatically. |
| Stop everything | `Stop-Service DekovinoWeb, DekovinoWorker, DekovinoApi` (as administrator). They start again with Windows or with the script. |

## Load testing

From PowerShell as administrator in the code folder (`cd C:\Dekovino`), so it can read the admin password:

```powershell
# 1. Restart without rate limits for this machine, then measure capacity:
.\deploy\windows\deploy-staging.ps1 -SkipBuild -LoadTestMode
.\tests\Load\run-load-test.ps1 -Scenario storefront -Users 100 -Duration 5m
.\tests\Load\run-load-test.ps1 -Scenario admin -Users 20 -Duration 5m

# 2. Back to normal, and check the flood and password-guessing protection:
.\deploy\windows\deploy-staging.ps1 -SkipBuild
.\tests\Load\run-load-test.ps1 -Scenario abuse
```

| Scenario | Simulates | Passes when |
|---|---|---|
| `storefront` | Signed-out shoppers: categories, brands, product lists and pages, offers, pincode check | Under 1% errors and 95% of responses under 800 ms (`-P95Ms` to change) |
| `admin` | Staff on the overview, clients, orders, payments and notifications | Same targets |
| `abuse` | One address sending 20 requests a second, and 30 wrong passwords | The excess is refused with 429 and a `Retry-After`, and the API still answers in under 500 ms |

Each run opens a live dashboard at http://localhost:5665 and writes a report to
`artifacts\load-tests\<scenario>-<time>.html`. Raise `-Users` step by step (50, 100, 200,
...) until a target is missed; that is the machine's capacity. Load-testing from the same
machine also loads it with k6 itself, so for exact numbers run k6 from a second computer
(`-BaseUrl https://<server>`; the server then rate-limits it, unless you add that
computer's address to `Api:RateLimit:ExemptNetworks`).

**Without `-LoadTestMode` you measure the rate limiter, not the server:** one address may
send 300 requests a minute, so most of a large test gets 429.

## DDoS and abuse protection: what is in place, and what isn't

**In the application (works here and in AWS):**
- **Rate limits.** Each signed-in user, or each address when signed out, may send 300
  requests a minute (`Api:RateLimit:PermitPerMinute`). Sign-in and token refresh are
  limited to 10 a minute per address, and the browser log relay to 60. The excess gets 429
  with `Retry-After`.
- **Account lockout** after 5 wrong passwords, for 15 minutes.
- **Connection limits** (Kestrel): at most 5000 open connections, request headers within
  15 seconds, at most 64 headers and 32 KB of headers, and idle connections closed after a
  minute.
- **Request time limit**: a request running over 30 seconds is stopped (504), so slow calls
  can't pile up (`Api:RequestTimeoutSeconds`). File transfers are exempt.
- **Body size limit**: 10 MB for API requests, 13 MB through Caddy.

**At the web server (Caddy, this machine):** slow or stalled clients are dropped, headers
are capped at 32 KB, and the API and Worker can't be reached except through it.

**What no single machine can do:** stop a large flood that fills the network connection.
That needs protection in front of the server, from a provider with more bandwidth than
the attacker. When the site goes public on AWS, that is CloudFront with AWS Shield
Standard (included) plus AWS WAF rate rules, which the Terraform doesn't have yet. If you
expose this Windows machine to the internet first, put Cloudflare's free plan in front of
it. Until then, keep the staging server on your private network.
