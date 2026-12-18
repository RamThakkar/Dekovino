#!/usr/bin/env bash
# Keeps the containers in step with Secrets Manager between deploys.
# The RDS password rotates by itself (every 7 days by default). deploy.sh copies it into
# secrets.env only when a release is deployed, so after a rotation the API and the worker kept
# the old password and every sign-in failed with "password authentication failed".
# A systemd timer (installed by deploy.sh) runs this every 5 minutes: it reads the same secrets
# as deploy.sh, and when any value changed it rewrites secrets.env and recreates only the API
# and the worker. Nothing happens while the values are the same.
set -euo pipefail

dir="${DEKOVINO_DIR:-/opt/dekovino}"
cd "$dir"

# A deploy holds this lock; skip this round instead of racing it.
exec 9>"$dir/.lock"
flock -n 9 || exit 0

set -a
# shellcheck source=/dev/null
. ./server.env
set +a

umask 077
tmp=$(mktemp)
trap 'rm -f "$tmp"' EXIT
for arn in $(jq -r '[.[].secret] | unique | .[]' secrets.json); do
  value=$(aws secretsmanager get-secret-value --region "$REGION" --secret-id "$arn" --query SecretString --output text)
  jq -r --arg arn "$arn" --argjson secret "$value" \
    '.[] | select(.secret == $arn) | "\(.name)=\($secret[.key] // error("missing key \(.key)"))"' secrets.json >> "$tmp"
done
if [ "$(wc -l < "$tmp")" != "$(jq length secrets.json)" ] || grep -q $'\r' "$tmp"; then
  echo "A secret value is missing or has a line break; keeping the current secrets.env."
  exit 1
fi

if cmp -s "$tmp" secrets.env; then
  exit 0
fi

echo "A secret changed in Secrets Manager (for example the database password was rotated): restarting the API and the worker."
cat "$tmp" > secrets.env
chmod 600 secrets.env
docker compose up -d api worker
