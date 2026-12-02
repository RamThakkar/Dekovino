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

variable "log_retention_days" {
  type    = number
  default = 30
}

variable "tags" {
  type    = map(string)
  default = {}
}
