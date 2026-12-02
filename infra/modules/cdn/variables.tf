variable "name_prefix" { type = string }

variable "frontend_buckets" {
  description = "Map of app name => { bucket_name, bucket_arn, domain_name (regional) }."
  type = map(object({
    bucket_name = string
    bucket_arn  = string
    domain_name = string
  }))
}

variable "assets_bucket" {
  description = "The private assets bucket: { bucket_name, bucket_arn, domain_name (regional) }."
  type = object({
    bucket_name = string
    bucket_arn  = string
    domain_name = string
  })
}

variable "assets_public_prefix" {
  description = "Key prefix of public files (Storage:S3:PublicPrefix). The only prefix CloudFront can read."
  type        = string
  default     = "public"
}

variable "assets_aliases" {
  description = "Optional CNAMEs for the public files distribution (require a us-east-1 ACM cert)."
  type        = list(string)
  default     = []
}

variable "app_aliases" {
  description = "Optional map of app name => list of CNAME aliases (require a us-east-1 ACM cert)."
  type        = map(list(string))
  default     = {}
}

variable "acm_certificate_arn" {
  description = "us-east-1 ACM certificate ARN for custom domains. Null = use default *.cloudfront.net."
  type        = string
  default     = null
}

variable "price_class" {
  type    = string
  default = "PriceClass_100"
}

variable "tags" {
  type    = map(string)
  default = {}
}
