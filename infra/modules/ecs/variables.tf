variable "name_prefix" { type = string }
variable "vpc_id" { type = string }
variable "public_subnet_ids" { type = list(string) }
variable "private_subnet_ids" { type = list(string) }
variable "alb_security_group_id" { type = string }
variable "ecs_security_group_id" { type = string }
variable "worker_security_group_id" { type = string }
variable "certificate_arn" { type = string }
variable "kms_key_arn" { type = string }
variable "assets_bucket_arn" { type = string }

variable "image_tag" {
  description = "Immutable image tag (e.g. git SHA) to deploy."
  type        = string
}

variable "secret_arns" {
  description = "Secrets Manager ARNs the execution role may read."
  type        = list(string)
  default     = []
}

variable "container_secrets" {
  description = "Secrets injected as env vars from Secrets Manager."
  type = list(object({
    name       = string
    value_from = string
  }))
  default = []
}

variable "api_environment" {
  type    = map(string)
  default = {}
}
variable "worker_environment" {
  type    = map(string)
  default = {}
}

variable "api_cpu" {
  type    = number
  default = 512
}
variable "api_memory" {
  type    = number
  default = 1024
}
variable "api_desired_count" {
  type    = number
  default = 2
}

variable "worker_cpu" {
  type    = number
  default = 512
}
variable "worker_memory" {
  type    = number
  default = 1024
}
variable "worker_desired_count" {
  type    = number
  default = 1
}

variable "otel_collector_image" {
  description = "AWS Distro for OpenTelemetry collector image run as a sidecar (pin a version)."
  type        = string
  default     = "public.ecr.aws/aws-observability/aws-otel-collector:v0.40.0"
}

variable "otel_collector_config" {
  description = "Config file bundled in the ADOT image: OTLP in, X-Ray traces and CloudWatch EMF metrics out."
  type        = string
  default     = "/etc/ecs/ecs-cloudwatch-xray.yaml"
}

variable "log_retention_days" {
  type    = number
  default = 30
}

variable "tags" {
  type    = map(string)
  default = {}
}

variable "api_max_count" {
  description = "Most API tasks autoscaling may run (at least api_desired_count)."
  type        = number
  default     = 6
}

variable "api_cpu_target" {
  description = "Average API CPU (%) autoscaling keeps the service at."
  type        = number
  default     = 60
}

variable "enable_waf" {
  description = "Put an AWS WAF web ACL (managed rules + rate limits) in front of the ALB."
  type        = bool
  default     = true
}

variable "waf_rate_limit" {
  description = "Requests per 5 minutes one IP may send to the API before it is blocked."
  type        = number
  default     = 3000
}

variable "waf_sign_in_rate_limit" {
  description = "Requests per 5 minutes one IP may send to the sign-in and one-time-code endpoints."
  type        = number
  default     = 100
}
