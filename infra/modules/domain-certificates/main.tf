#
# TLS certificates for a custom domain in Route 53, validated by DNS:
# - the API's certificate in the stack's region (the ALB);
# - the web apps' and media certificate in us-east-1 (CloudFront only accepts those).
#

terraform {
  required_version = ">= 1.9.0"
  required_providers {
    aws = {
      source                = "hashicorp/aws"
      version               = "~> 5.70"
      configuration_aliases = [aws.us_east_1]
    }
  }
}

variable "hosted_zone_id" { type = string }
variable "api_hostname" { type = string }

variable "cdn_hostnames" {
  description = "Every CloudFront hostname (web apps and media); the first is the certificate's name."
  type        = list(string)
}

variable "tags" {
  type    = map(string)
  default = {}
}

resource "aws_acm_certificate" "api" {
  domain_name       = var.api_hostname
  validation_method = "DNS"
  tags              = var.tags

  lifecycle {
    create_before_destroy = true
  }
}

resource "aws_acm_certificate" "cdn" {
  provider                  = aws.us_east_1
  domain_name               = var.cdn_hostnames[0]
  subject_alternative_names = slice(var.cdn_hostnames, 1, length(var.cdn_hostnames))
  validation_method         = "DNS"
  tags                      = var.tags

  lifecycle {
    create_before_destroy = true
  }
}

locals {
  validations = merge(
    { for o in aws_acm_certificate.api.domain_validation_options : o.domain_name => o },
    { for o in aws_acm_certificate.cdn.domain_validation_options : o.domain_name => o },
  )
}

resource "aws_route53_record" "validation" {
  for_each        = local.validations
  zone_id         = var.hosted_zone_id
  name            = each.value.resource_record_name
  type            = each.value.resource_record_type
  records         = [each.value.resource_record_value]
  ttl             = 300
  allow_overwrite = true
}

resource "aws_acm_certificate_validation" "api" {
  certificate_arn         = aws_acm_certificate.api.arn
  validation_record_fqdns = [for o in aws_acm_certificate.api.domain_validation_options : aws_route53_record.validation[o.domain_name].fqdn]
}

resource "aws_acm_certificate_validation" "cdn" {
  provider                = aws.us_east_1
  certificate_arn         = aws_acm_certificate.cdn.arn
  validation_record_fqdns = [for o in aws_acm_certificate.cdn.domain_validation_options : aws_route53_record.validation[o.domain_name].fqdn]
}

output "api_certificate_arn" {
  value = aws_acm_certificate_validation.api.certificate_arn
}

output "cdn_certificate_arn" {
  value = aws_acm_certificate_validation.cdn.certificate_arn
}
