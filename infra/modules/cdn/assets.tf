#
# Public application files (product images, banners, brand thumbnails,
# e-catalogues): a CloudFront distribution in front of the PRIVATE assets bucket.
# Its origin path is the public prefix, so CloudFront can only ever reach
# "<public_prefix>/*"; private files (ID proofs) stay reachable only through
# presigned URLs. The app sets Storage__S3__PublicBaseUrl to this domain.
#
# Public objects are written with SSE-S3 (AES256), which CloudFront OAC can
# read without KMS grants; private objects keep SSE-KMS.
#

resource "aws_cloudfront_origin_access_control" "assets" {
  name                              = "${var.name_prefix}-assets-oac"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

resource "aws_cloudfront_distribution" "assets" {
  enabled     = true
  comment     = "${var.name_prefix} public files"
  price_class = var.price_class
  aliases     = var.assets_aliases
  tags        = var.tags

  origin {
    domain_name              = var.assets_bucket.domain_name
    origin_id                = "s3-assets"
    origin_path              = "/${var.assets_public_prefix}"
    origin_access_control_id = aws_cloudfront_origin_access_control.assets.id
  }

  default_cache_behavior {
    target_origin_id       = "s3-assets"
    viewer_protocol_policy = "redirect-to-https"
    allowed_methods        = ["GET", "HEAD", "OPTIONS"]
    cached_methods         = ["GET", "HEAD"]
    compress               = true
    # AWS managed "CachingOptimized": keys are unique per upload, so files never change.
    cache_policy_id = "658327ea-f89d-4fab-a63d-7e88639e58f6"
    # AWS managed "SimpleCORS" (Access-Control-Allow-Origin: *): the in-app PDF viewer reads
    # catalogue PDFs with fetch, which needs CORS. Added at the edge so cached copies have it too.
    response_headers_policy_id = "60669652-455b-4ae9-85a4-c4c02393f86c"
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  dynamic "viewer_certificate" {
    for_each = var.acm_certificate_arn == null || length(var.assets_aliases) == 0 ? [] : [1]
    content {
      acm_certificate_arn      = var.acm_certificate_arn
      ssl_support_method       = "sni-only"
      minimum_protocol_version = "TLSv1.2_2021"
    }
  }

  dynamic "viewer_certificate" {
    for_each = var.acm_certificate_arn == null || length(var.assets_aliases) == 0 ? [1] : []
    content {
      cloudfront_default_certificate = true
    }
  }
}

# The assets bucket policy (owned here because it needs the distribution ARN):
# CloudFront may read the public prefix only, and every request must use TLS.
data "aws_iam_policy_document" "assets" {
  statement {
    sid       = "CloudFrontReadsPublicFiles"
    actions   = ["s3:GetObject"]
    resources = ["${var.assets_bucket.bucket_arn}/${var.assets_public_prefix}/*"]
    principals {
      type        = "Service"
      identifiers = ["cloudfront.amazonaws.com"]
    }
    condition {
      test     = "StringEquals"
      variable = "AWS:SourceArn"
      values   = [aws_cloudfront_distribution.assets.arn]
    }
  }

  statement {
    sid       = "DenyInsecureTransport"
    effect    = "Deny"
    actions   = ["s3:*"]
    resources = [var.assets_bucket.bucket_arn, "${var.assets_bucket.bucket_arn}/*"]
    principals {
      type        = "*"
      identifiers = ["*"]
    }
    condition {
      test     = "Bool"
      variable = "aws:SecureTransport"
      values   = ["false"]
    }
  }
}

resource "aws_s3_bucket_policy" "assets" {
  bucket = var.assets_bucket.bucket_name
  policy = data.aws_iam_policy_document.assets.json
}
