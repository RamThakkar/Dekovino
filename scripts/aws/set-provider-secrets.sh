#!/usr/bin/env bash
# Puts the real provider credentials in the environment's "<prefix>/providers" secret.
# Keys missing from the file keep their current value, so a partial file updates only those.
#   ./scripts/aws/set-provider-secrets.sh <dev|staging|production|starter> <secrets.json> [region]
# Template: scripts/aws/provider-secrets.example.json; save yours as provider-secrets.json (gitignored).
# The running tasks read secrets at start: run ./scripts/aws/restart-services.sh afterwards.
set -euo pipefail
env="${1:?Usage: $0 <dev|staging|production|starter> <secrets.json> [region]}"
file="${2:?Usage: $0 <dev|staging|production|starter> <secrets.json> [region]}"
region="${3:-ap-south-1}"
secret="dekovino-${env}/providers"

jq -e 'type == "object" and ([.[] | type] | all(. == "string"))' "$file" >/dev/null \
  || { echo "$file must be a JSON object of string values."; exit 1; }

current=$(aws secretsmanager get-secret-value --region "$region" --secret-id "$secret" --query SecretString --output text)
merged=$(jq -n --argjson current "$current" --slurpfile new "$file" '$current + $new[0]')
aws secretsmanager put-secret-value --region "$region" --secret-id "$secret" --secret-string "$merged" >/dev/null
echo "Updated $secret: $(jq -r 'keys | join(", ")' "$file")."
