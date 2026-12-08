#!/usr/bin/env bash
# Restarts the API and worker tasks so they read changed secrets (rolling, no downtime).
#   ./scripts/aws/restart-services.sh <dev|staging|production> [region]
set -euo pipefail
env="${1:?Usage: $0 <dev|staging|production> [region]}"
region="${2:-ap-south-1}"
cluster="dekovino-${env}-cluster"
for service in "dekovino-${env}-api" "dekovino-${env}-worker"; do
  aws ecs update-service --region "$region" --cluster "$cluster" --service "$service" --force-new-deployment >/dev/null
  echo "Restarting $service."
done
aws ecs wait services-stable --region "$region" --cluster "$cluster" --services "dekovino-${env}-api" "dekovino-${env}-worker"
echo "Both services are running the new tasks."
