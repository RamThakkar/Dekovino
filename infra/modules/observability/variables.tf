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

# Application log events (structured JSON logs, matched by event id)
variable "api_log_group_name" { type = string }
variable "worker_log_group_name" { type = string }
variable "log_event_alarm_period_seconds" {
  description = "Window over which log events are counted for the alarms below."
  type        = number
  default     = 300
}
variable "sign_in_failure_threshold" {
  description = "Failed sign-ins per window that raise an alarm (credential stuffing)."
  type        = number
  default     = 50
}
variable "account_lockout_threshold" {
  description = "Account lockouts per window that raise an alarm."
  type        = number
  default     = 5
}
variable "app_error_threshold" {
  description = "Error/Critical log lines per window (API and worker) that raise an alarm."
  type        = number
  default     = 10
}

variable "tags" {
  type    = map(string)
  default = {}
}
