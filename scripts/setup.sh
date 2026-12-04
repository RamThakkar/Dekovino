#!/usr/bin/env bash
# One-command local setup for Dekovino.
#   ./scripts/setup.sh            check tools, start SQL Server + Redis, restore, install
#   ./scripts/setup.sh --no-data  skip starting the Docker data services
# Works on macOS, Linux, WSL and Git Bash.
set -euo pipefail
cd "$(dirname "$0")/.."

START_DATA=1
[[ "${1:-}" == "--no-data" ]] && START_DATA=0

fail=0
need() { # name, command, hint
  if command -v "$2" >/dev/null 2>&1; then echo "ok       $1"; else echo "MISSING  $1  ->  $3"; fail=1; fi
}

echo "== Checking tools =="
need ".NET SDK"  dotnet "install .NET 10 SDK from https://dotnet.microsoft.com/download (version is pinned in global.json)"
need "Node.js"   node   "install Node 22 (see .nvmrc), e.g. with nvm or fnm"
if (( START_DATA )); then need "Docker" docker "install Docker Desktop or Docker Engine (or re-run with --no-data)"; fi
need "git"       git    "install git"

if command -v dotnet >/dev/null 2>&1; then
  want=$(grep -o '"version": *"[^"]*"' global.json | head -1 | sed 's/.*"\([0-9][^"]*\)"/\1/')
  have=$(dotnet --version 2>/dev/null || true)
  if [[ "${have%%.*}" != "${want%%.*}" ]]; then
    echo "WRONG    .NET SDK $have found, global.json needs $want (major ${want%%.*})"; fail=1
  fi
fi
if command -v node >/dev/null 2>&1; then
  major=$(node --version | sed 's/^v//; s/\..*//')
  if (( major < 22 )); then echo "WRONG    Node $major found, need 22+"; fail=1; fi
fi
if (( fail )); then echo; echo "Fix the items above and run this script again."; exit 1; fi

if ! command -v pnpm >/dev/null 2>&1; then
  echo "== Enabling pnpm through corepack =="
  corepack enable
fi

if (( START_DATA )); then
  echo "== Starting SQL Server, Redis and RustFS (Docker) =="
  docker compose -f deploy/local/docker-compose.yml up -d --wait sqlserver redis rustfs
fi

echo "== Trusting the local HTTPS dev certificate =="
dotnet dev-certs https --trust || echo "Could not trust the dev certificate automatically; the browser may warn on https://localhost:7443."

echo "== Restoring and building the backend =="
dotnet restore Dekovino.sln
dotnet build Dekovino.sln -c Debug --no-restore

echo "== Installing frontend dependencies =="
(cd src/Frontend && pnpm install)

cat <<'MSG'

Setup finished.

  Backend   dotnet run --project src/Backend/Hosts/Dekovino.Api --launch-profile https
            Swagger: https://localhost:7443/swagger
            First run creates the local database and the admin user
            (admin@dekovino.local / ChangeMe!Dev12345, development only).

  Frontend  cd src/Frontend && pnpm dev          (all five apps, ports 5173-5177)

Details: docs/guides/getting-started.md
MSG
