#!/usr/bin/env bash
# Creates the Terraform state bucket for one environment (once per AWS account and environment):
# versioned, encrypted, private. Terraform's S3 native locking (use_lockfile) needs nothing else.
#   ./scripts/aws/bootstrap-state.sh <dev|staging|production|starter> [region]
set -euo pipefail
env="${1:?Usage: $0 <dev|staging|production|starter> [region]}"
region="${2:-ap-south-1}"
bucket="dekovino-tfstate-${env}"

if aws s3api head-bucket --bucket "$bucket" 2>/dev/null; then
  echo "State bucket $bucket already exists."
else
  aws s3api create-bucket --bucket "$bucket" --region "$region" --create-bucket-configuration "LocationConstraint=$region"
  echo "Created $bucket."
fi
aws s3api put-bucket-versioning --bucket "$bucket" --versioning-configuration Status=Enabled
aws s3api put-bucket-encryption --bucket "$bucket" \
  --server-side-encryption-configuration '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"aws:kms"}}]}'
aws s3api put-public-access-block --bucket "$bucket" \
  --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
echo "Next: cp infra/environments/${env}/backend.hcl.example infra/environments/${env}/backend.hcl (bucket = \"$bucket\")."
