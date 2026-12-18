#!/usr/bin/env bash
# Deploys one release on the starter server. The "Deploy starter to AWS" workflow runs it
# through SSM after pushing the images and the web apps:
#   sudo bash deploy.sh <releases-bucket> <image-tag> [reset-data]
# Steps: files and settings from S3, secrets from Secrets Manager, pull the images, migrate
# the database (stops here if it fails, the old release keeps running), start the new
# containers, wait for the API, publish the web apps.
# reset-data (staging only): before the migration, stops the API and the worker, drops and
# recreates both databases and deletes every uploaded file in the assets bucket. The API then
# starts on an empty database, creates the first Super Admin again (SeedAdminPassword) and loads
# the sample data.
set -euo pipefail

bucket="${1:?Usage: deploy.sh <releases-bucket> <image-tag>}"
tag="${2:?Usage: deploy.sh <releases-bucket> <image-tag> [reset-data]}"
reset="${3:-}"
dir=/opt/dekovino
mkdir -p "$dir/site"
cd "$dir"
umask 077
# Held for the whole deploy: refresh-secrets.sh (the 5-minute timer) skips its round meanwhile.
exec 9>"$dir/.lock"
flock 9

echo "== Files and settings"
aws s3 cp "s3://$bucket/deploy/" "$dir/" --recursive --only-show-errors
set -a
# shellcheck source=/dev/null
. ./server.env
set +a
{ cat server.env; echo; echo "IMAGE_TAG=$tag"; } > .env

echo "== Secrets"
# secrets.json: [{ name, secret, key }]. Each secret is read once; values are written raw.
tmp=$(mktemp)
trap 'rm -f "$tmp"' EXIT
for arn in $(jq -r '[.[].secret] | unique | .[]' secrets.json); do
  value=$(aws secretsmanager get-secret-value --region "$REGION" --secret-id "$arn" --query SecretString --output text)
  jq -r --arg arn "$arn" --argjson secret "$value" \
    '.[] | select(.secret == $arn) | "\(.name)=\($secret[.key] // error("missing key \(.key)"))"' secrets.json >> "$tmp"
done
# One line per setting: a value with a line break would split into a bogus setting.
if [ "$(wc -l < "$tmp")" != "$(jq length secrets.json)" ] || grep -q $'\r' "$tmp"; then
  echo "A secret value contains a line break; fix it in Secrets Manager."
  exit 1
fi
mv "$tmp" secrets.env
chmod 600 secrets.env app.env .env

echo "== Images $tag"
aws ecr get-login-password --region "$REGION" | docker login --username AWS --password-stdin "$REGISTRY" >/dev/null
docker compose pull --quiet api worker redis web

if [ "$reset" = "reset-data" ]; then
  echo "== Reset staging data"
  setting() { grep -m1 "^$1=" "$2" | cut -d= -f2- || true; }
  if [ "$(setting ASPNETCORE_ENVIRONMENT app.env)" != "Staging" ]; then
    echo "Reset is for staging only; this server runs $(setting ASPNETCORE_ENVIRONMENT app.env)."
    exit 1
  fi
  connection=$(setting ConnectionStrings__Default app.env)
  db_host=$(sed -n 's/.*Host=\([^;]*\);.*/\1/p' <<< "$connection")
  db_user=$(sed -n 's/.*Username=\([^;]*\);.*/\1/p' <<< "$connection")
  db_password=$(setting Database__Password secrets.env)
  assets=$(setting Storage__S3__BucketName app.env)
  if [ -z "$db_host" ] || [ -z "$db_user" ] || [ -z "$db_password" ] || [ -z "$assets" ]; then
    echo "Could not read the database or bucket settings; nothing was reset."
    exit 1
  fi
  docker compose stop api worker || true
  docker run --rm -e PGPASSWORD="$db_password" postgres:17-alpine \
    psql "host=$db_host port=5432 dbname=postgres user=$db_user sslmode=require" -v ON_ERROR_STOP=1 \
    -c 'DROP DATABASE IF EXISTS "Dekovino" WITH (FORCE);' \
    -c 'DROP DATABASE IF EXISTS "Dekovino_Hangfire" WITH (FORCE);' \
    -c 'CREATE DATABASE "Dekovino";' \
    -c 'CREATE DATABASE "Dekovino_Hangfire";'
  for prefix in public private tmp; do
    aws s3 rm "s3://$assets/$prefix/" --recursive --only-show-errors
  done
  echo "Both databases are empty and the uploaded files are deleted."
fi

echo "== Database migration"
docker compose up -d redis
docker compose run --rm --no-deps api migrate

echo "== Start"
docker compose up -d --remove-orphans

echo "== Wait for the API"
for attempt in $(seq 1 30); do
  if docker compose exec -T web wget -q -O /dev/null http://api:8080/health/ready; then
    echo "The API is ready."
    break
  fi
  if [ "$attempt" = 30 ]; then
    echo "The API did not become ready. Last log lines:"
    docker compose logs --tail 80 api || true
    exit 1
  fi
  sleep 5
done

echo "== Secret refresh timer"
# Every 5 minutes refresh-secrets.sh compares Secrets Manager with secrets.env and restarts the
# API and the worker when a value changed, so a rotated database password never locks the app out.
chmod 700 refresh-secrets.sh
cat > /etc/systemd/system/dekovino-secrets-refresh.service <<UNIT
[Unit]
Description=Reload the Dekovino secrets when Secrets Manager changed them
[Service]
Type=oneshot
ExecStart=$dir/refresh-secrets.sh
UNIT
cat > /etc/systemd/system/dekovino-secrets-refresh.timer <<UNIT
[Unit]
Description=Check the Dekovino secrets every 5 minutes
[Timer]
OnBootSec=2min
OnUnitActiveSec=5min
[Install]
WantedBy=timers.target
UNIT
systemctl daemon-reload
systemctl enable --now dekovino-secrets-refresh.timer

echo "== Web apps"
# --exact-timestamps: by default a download sync skips a file of the same size, so a new
# index.html as long as the old one (only the asset hashes differ) would stay old while --delete
# removes the assets it points to: a blank page.
aws s3 sync "s3://$bucket/site/$tag/" site/ --delete --exact-timestamps --only-show-errors
chmod -R a+rX site

echo "== Clean up old images"
docker image prune -af --filter "until=168h" >/dev/null

echo "Deployed $tag on https://$SITE_HOST"
