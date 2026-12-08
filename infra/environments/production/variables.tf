variable "product" {
  description = "Product prefix (e.g. acme)."
  type        = string
  default     = "dekovino"
}

variable "environment" {
  type    = string
  default = "production"
}

variable "region" {
  type    = string
  default = "ap-south-1"
}

variable "vpc_cidr" {
  type    = string
  default = "10.30.0.0/16"
}

variable "availability_zones" {
  type    = list(string)
  default = ["ap-south-1a", "ap-south-1b"]
}

variable "certificate_arn" {
  description = "ACM certificate (this region) for the API's HTTPS listener. Needed only without domain_name; with a domain the certificate is created."
  type        = string
  default     = ""
}

variable "domain_name" {
  description = "Custom domain in Route 53 (e.g. dekovino.com): api., admin., client., designer., media. and the storefront at the apex. Empty = AWS hostnames."
  type        = string
  default     = ""
}

variable "hosted_zone_id" {
  description = "Route 53 hosted zone of domain_name."
  type        = string
  default     = ""
}

variable "app_settings" {
  description = "Non-secret provider settings (payments, email, SMS, WhatsApp, admin contact); see modules/app-config/variables.tf."
  type        = any
  default     = {}
}

variable "image_tag" {
  description = "Container image tag to deploy: the git commit SHA pushed by the deploy workflow (ECR tags are immutable)."
  type        = string
}

variable "alert_emails" {
  description = "Emails subscribed to CloudWatch alerts."
  type        = list(string)
  default     = []
}

variable "extra_allowed_origins" {
  description = "Additional browser origins for the API (custom frontend domains), e.g. https://admin.dekovino.com."
  type        = list(string)
  default     = []
}
