#
# CDN module: a CloudFront distribution per frontend app, serving the PRIVATE S3
# hosting buckets via Origin Access Control (OAC). Buckets stay private; only
# CloudFront can read them. SPA routing is handled by rewriting 403/404 to
# /index.html. HTTPS enforced; long-cache for hashed assets.
#
# NOTE: an ACM certificate used by CloudFront MUST live in us-east-1. Pass such a
# cert ARN (and the matching aliases) via variables, or omit for the default
# *.cloudfront.net domain.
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

locals {
  apps = var.frontend_buckets # map(app => { bucket_name, bucket_arn, domain_name })
}

resource "aws_cloudfront_origin_access_control" "this" {
  for_each                          = local.apps
  name                              = "${var.name_prefix}-${each.key}-oac"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

resource "aws_cloudfront_distribution" "this" {
  for_each            = local.apps
  enabled             = true
  default_root_object = "index.html"
  comment             = "${var.name_prefix} ${each.key} frontend"
  price_class         = var.price_class
  aliases             = lookup(var.app_aliases, each.key, [])
  tags                = var.tags

  origin {
    domain_name              = each.value.domain_name
    origin_id                = "s3-${each.key}"
    origin_access_control_id = aws_cloudfront_origin_access_control.this[each.key].id
  }

  default_cache_behavior {
    target_origin_id       = "s3-${each.key}"
    viewer_protocol_policy = "redirect-to-https"
    allowed_methods        = ["GET", "HEAD", "OPTIONS"]
    cached_methods         = ["GET", "HEAD"]
    compress               = true
    # AWS managed "CachingOptimized" policy.
    cache_policy_id = "658327ea-f89d-4fab-a63d-7e88639e58f6"
  }

  # SPA fallback: client-side routes resolve to index.html.
  custom_error_response {
    error_code         = 403
    response_code      = 200
    response_page_path = "/index.html"
  }
  custom_error_response {
    error_code         = 404
    response_code      = 200
    response_page_path = "/index.html"
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  dynamic "viewer_certificate" {
    for_each = var.acm_certificate_arn == null ? [] : [1]
    content {
      acm_certificate_arn      = var.acm_certificate_arn
      ssl_support_method       = "sni-only"
      minimum_protocol_version = "TLSv1.2_2021"
    }
  }

  dynamic "viewer_certificate" {
    for_each = var.acm_certificate_arn == null ? [1] : []
    content {
      cloudfront_default_certificate = true
    }
  }
}

# Bucket policy granting ONLY this distribution read access (keeps bucket private).
data "aws_iam_policy_document" "oac" {
  for_each = local.apps
  statement {
    actions   = ["s3:GetObject"]
    resources = ["${each.value.bucket_arn}/*"]
    principals {
      type        = "Service"
      identifiers = ["cloudfront.amazonaws.com"]
    }
    condition {
      test     = "StringEquals"
      variable = "AWS:SourceArn"
      values   = [aws_cloudfront_distribution.this[each.key].arn]
    }
  }
}

resource "aws_s3_bucket_policy" "oac" {
  for_each = local.apps
  bucket   = each.value.bucket_name
  policy   = data.aws_iam_policy_document.oac[each.key].json
}
