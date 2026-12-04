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
  description = "ACM certificate ARN for the ALB HTTPS listener."
  type        = string
}

variable "image_tag" {
  description = "Container image tag to deploy (git SHA)."
  type        = string
  default     = "latest"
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
