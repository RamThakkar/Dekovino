#!/usr/bin/env bash
# EF Core migrations for every module (contexts listed in scripts/ef-contexts.txt).
#   ./scripts/migrations.sh add <Name>   add migration <Name> to each context whose model changed
#   ./scripts/migrations.sh check        fail if any context has model changes without a migration (CI)
#   ./scripts/migrations.sh list         list each context's migrations
# Design time builds the contexts from the API host in Development; no database is needed.
set -euo pipefail
cd "$(dirname "$0")/.."

HOST=src/Backend/Hosts/Dekovino.Api
CONFIGURATION="${CONFIGURATION:-Debug}"
export ASPNETCORE_ENVIRONMENT=Development DOTNET_ENVIRONMENT=Development

command="${1:-}"
name="${2:-}"
case "$command" in
  add) [[ -n "$name" ]] || { echo "Usage: $0 add <MigrationName>"; exit 2; } ;;
  check|list) ;;
  *) echo "Usage: $0 add <MigrationName> | check | list"; exit 2 ;;
esac

dotnet tool restore >/dev/null
if [[ "${NO_BUILD:-}" != "1" ]]; then
  dotnet build "$HOST" -c "$CONFIGURATION" -nologo -v quiet
fi

ef() { dotnet ef "$@" --no-build -c "$context" -p "$project" -s "$HOST" --configuration "$CONFIGURATION"; }

pending=()
while read -r context project; do
  [[ -z "$context" || "$context" == \#* ]] && continue
  case "$command" in
    list)
      echo "== $context"; ef migrations list --no-connect ;;
    check|add)
      if output=$(ef migrations has-pending-model-changes 2>&1); then
        echo "ok       $context"
      elif grep -qi "changes have been made" <<<"$output"; then
        echo "CHANGED  $context"
        pending+=("$context $project")
      else
        echo "ERROR    $context"; echo "$output"; exit 1
      fi ;;
  esac
done < scripts/ef-contexts.txt

if [[ "$command" == "check" && ${#pending[@]} -gt 0 ]]; then
  echo
  echo "The model changed without a migration. Run: ./scripts/migrations.sh add <Name>"
  exit 1
fi

if [[ "$command" == "add" ]]; then
  if [[ ${#pending[@]} -eq 0 ]]; then echo "No model changes; nothing to add."; exit 0; fi
  for entry in "${pending[@]}"; do
    read -r context project <<<"$entry"
    echo "== Adding $name to $context"
    ef migrations add "$name" -o Persistence/Migrations
  done
fi
