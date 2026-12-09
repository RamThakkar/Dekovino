#!/usr/bin/env bash
# Deploys one release on the starter server. The "Deploy starter to AWS" workflow runs it
# through SSM after pushing the images and the web apps:
#   sudo bash deploy.sh <releases-bucket> <image-tag>
# Steps: files and settings from S3, secrets from Secrets Manager, pull the images, migrate
# the database (stops here if it fails, the old release keeps running), start the new
# containers, wait for the API, publish the web apps.
set -euo pipefail

bucket="${1:?Usage: deploy.sh <releases-bucket> <image-tag>}"
tag="${2:?Usage: deploy.sh <releases-bucket> <image-tag>}"
dir=/opt/dekovino
mkdir -p "$dir/site"
cd "$dir"
umask 077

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

echo "== Web apps"
aws s3 sync "s3://$bucket/site/$tag/" site/ --delete --only-show-errors
chmod -R a+rX site

echo "== Clean up old images"
docker image prune -af --filter "until=168h" >/dev/null

echo "Deployed $tag on https://$SITE_HOST"
