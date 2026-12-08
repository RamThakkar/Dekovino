#!/usr/bin/env bash
# The deployment's migration step on AWS: runs the API image once with the command "migrate"
# (EF Core migrations of every module, the Hangfire database, the first admin), in the API's
# private subnets, and fails if the task doesn't exit with 0.
#   ./scripts/aws/run-migration.sh <dev|staging|production> <api image> [region]
# The image defaults to the one the API service runs now.
set -euo pipefail
env="${1:?Usage: $0 <dev|staging|production> [api image] [region]}"
image="${2:-}"
region="${3:-ap-south-1}"
cluster="dekovino-${env}-cluster"
service="dekovino-${env}-api"
export AWS_REGION="$region"

# The API's task definition (its settings and secrets), with the new image, as "<family>-migrate".
current=$(aws ecs describe-services --cluster "$cluster" --services "$service" --query 'services[0].taskDefinition' --output text)
definition=$(aws ecs describe-task-definition --task-definition "$current" --query taskDefinition)
migration=$(jq --arg image "$image" '
  {
    family: (.family + "-migrate"),
    taskRoleArn, executionRoleArn, networkMode, requiresCompatibilities, cpu, memory,
    containerDefinitions: [.containerDefinitions[] | if .name == "api" and $image != "" then .image = $image else . end]
  }' <<<"$definition")
arn=$(aws ecs register-task-definition --cli-input-json "$migration" --query taskDefinition.taskDefinitionArn --output text)

network=$(aws ecs describe-services --cluster "$cluster" --services "$service" \
  --query 'services[0].networkConfiguration.awsvpcConfiguration' --output json)
subnets=$(jq -r '.subnets | join(",")' <<<"$network")
groups=$(jq -r '.securityGroups | join(",")' <<<"$network")

echo "Running the migration with $(jq -r '.containerDefinitions[] | select(.name == "api") | .image' <<<"$migration")..."
task=$(aws ecs run-task --cluster "$cluster" --task-definition "$arn" --launch-type FARGATE \
  --network-configuration "awsvpcConfiguration={subnets=[$subnets],securityGroups=[$groups],assignPublicIp=DISABLED}" \
  --overrides '{"containerOverrides":[{"name":"api","command":["migrate"]}]}' \
  --query 'tasks[0].taskArn' --output text)

aws ecs wait tasks-stopped --cluster "$cluster" --tasks "$task"
code=$(aws ecs describe-tasks --cluster "$cluster" --tasks "$task" --query "tasks[0].containers[?name=='api'].exitCode | [0]" --output text)
if [ "$code" != "0" ]; then
  reason=$(aws ecs describe-tasks --cluster "$cluster" --tasks "$task" --query 'tasks[0].stoppedReason' --output text)
  echo "The migration failed (exit code $code: $reason). Logs: CloudWatch /ecs/dekovino-${env}/api, stream api/api/${task##*/}."
  exit 1
fi
echo "The database is up to date."
