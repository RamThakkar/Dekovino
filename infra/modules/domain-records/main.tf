#
# DNS for a custom domain: the API hostname to the ALB, each web app hostname to its
# CloudFront distribution, and the media hostname to the public files distribution.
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

variable "hosted_zone_id" { type = string }
variable "api_hostname" { type = string }
variable "alb_dns_name" { type = string }
variable "alb_zone_id" { type = string }

variable "cdn_records" {
  description = "Hostname => CloudFront distribution domain name."
  type        = map(string)
}

locals {
  # Every CloudFront distribution lives in this hosted zone (fixed by AWS).
  cloudfront_zone_id = "Z2FDTNDATAQYW2"
}

resource "aws_route53_record" "api" {
  zone_id = var.hosted_zone_id
  name    = var.api_hostname
  type    = "A"

  alias {
    name                   = var.alb_dns_name
    zone_id                = var.alb_zone_id
    evaluate_target_health = true
  }
}

resource "aws_route53_record" "cdn" {
  for_each = var.cdn_records
  zone_id  = var.hosted_zone_id
  name     = each.key
  type     = "A"

  alias {
    name                   = each.value
    zone_id                = local.cloudfront_zone_id
    evaluate_target_health = false
  }
}
