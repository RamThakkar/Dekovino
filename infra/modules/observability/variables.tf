variable "name_prefix" { type = string }
variable "kms_key_arn" { type = string }

variable "alert_emails" {
  description = "Email addresses subscribed to the alert topic."
  type        = list(string)
  default     = []
}

# ALB
variable "alb_arn_suffix" {
  description = "ARN suffix of the ALB (app/<name>/<id>) for CloudWatch dimensions."
  type        = string
}
variable "alb_5xx_threshold" {
  type    = number
  default = 10
}
variable "alb_latency_threshold_seconds" {
  type    = number
  default = 2
}

# ECS
variable "ecs_cluster_name" { type = string }
variable "api_service_name" { type = string }
variable "api_min_running_tasks" {
  type    = number
  default = 1
}

# RDS
variable "rds_instance_id" { type = string }
variable "rds_cpu_threshold" {
  type    = number
  default = 80
}
variable "rds_free_storage_bytes_threshold" {
  description = "Alarm when free storage drops below this many bytes (default 5 GiB)."
  type        = number
  default     = 5368709120
}

# Redis
variable "redis_replication_group_id" { type = string }
variable "redis_cpu_threshold" {
  type    = number
  default = 75
}

variable "tags" {
  type    = map(string)
  default = {}
}
