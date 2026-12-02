#
# Storage module: private S3 assets bucket (SSE-KMS, versioned, public access
# fully blocked, lifecycle rule to expire temp objects) plus the frontend static
# hosting bucket fronted by CloudFront (OAC — bucket stays private).
#

terraform {
  required_version = ">= 1.9.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.70"
    }
  }
}

# ---- Private application assets bucket (uploads, designs, etc.) ----
resource "aws_s3_bucket" "assets" {
  bucket = "${var.name_prefix}-assets"
  tags   = var.tags
}

resource "aws_s3_bucket_public_access_block" "assets" {
  bucket                  = aws_s3_bucket.assets.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_server_side_encryption_configuration" "assets" {
  bucket = aws_s3_bucket.assets.id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm     = "aws:kms"
      kms_master_key_id = var.kms_key_arn
    }
    bucket_key_enabled = true
  }
}

resource "aws_s3_bucket_versioning" "assets" {
  bucket = aws_s3_bucket.assets.id
  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_lifecycle_configuration" "assets" {
  bucket = aws_s3_bucket.assets.id

  # Expire temporary objects (matches the worker's temp-file cleanup prefix).
  rule {
    id     = "expire-temp"
    status = "Enabled"
    filter {
      prefix = "tmp/"
    }
    expiration {
      days = 1
    }
  }

  # Clean up old noncurrent versions to control cost.
  rule {
    id     = "expire-noncurrent"
    status = "Enabled"
    filter {}
    noncurrent_version_expiration {
      noncurrent_days = 30
    }
  }
}

# ---- Frontend static hosting bucket (served via CloudFront, kept private) ----
resource "aws_s3_bucket" "frontend" {
  for_each = toset(var.frontend_app_names)
  bucket   = "${var.name_prefix}-web-${each.key}"
  tags     = var.tags
}

resource "aws_s3_bucket_public_access_block" "frontend" {
  for_each                = aws_s3_bucket.frontend
  bucket                  = each.value.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_server_side_encryption_configuration" "frontend" {
  for_each = aws_s3_bucket.frontend
  bucket   = each.value.id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}
