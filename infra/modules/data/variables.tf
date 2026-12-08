variable "name_prefix" { type = string }
variable "private_subnet_ids" { type = list(string) }
variable "rds_security_group_id" { type = string }
variable "redis_security_group_id" { type = string }
variable "kms_key_arn" { type = string }

variable "db_master_username" {
  type    = string
  default = "dkadmin"
}

variable "postgres_engine_version" {
  description = "PostgreSQL major version (RDS picks the latest minor and keeps it patched)."
  type        = string
  default     = "17"
}
variable "rds_instance_class" {
  type    = string
  default = "db.t4g.small"
}
variable "rds_allocated_storage" {
  type    = number
  default = 50
}
variable "rds_max_allocated_storage" {
  type    = number
  default = 200
}
variable "multi_az" {
  type    = bool
  default = false
}
variable "deletion_protection" {
  type    = bool
  default = true
}
variable "skip_final_snapshot" {
  type    = bool
  default = false
}

# Backups (§15)
variable "backup_retention_days" {
  type    = number
  default = 14
}
variable "backup_window" {
  type    = string
  default = "17:00-18:00" # UTC (off-peak for IST)
}
variable "maintenance_window" {
  type    = string
  default = "Sun:18:30-Sun:19:30"
}

# Cache
variable "cache_engine" {
  type    = string
  default = "valkey"
}
variable "cache_engine_version" {
  type    = string
  default = "8.0"
}
variable "cache_node_type" {
  type    = string
  default = "cache.t3.micro"
}
variable "cache_num_nodes" {
  type    = number
  default = 1
}
variable "cache_snapshot_retention_days" {
  type    = number
  default = 1
}

variable "tags" {
  type    = map(string)
  default = {}
}
