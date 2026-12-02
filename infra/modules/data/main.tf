#
# Data module: RDS for SQL Server (private, encrypted, automated backups + PITR)
# and ElastiCache (Redis/Valkey, private). The DB master password is pulled from
# Secrets Manager — never hard-coded.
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

# ---- RDS SQL Server ----

resource "aws_db_subnet_group" "this" {
  name       = "${var.name_prefix}-db-subnets"
  subnet_ids = var.private_subnet_ids
  tags       = var.tags
}

resource "aws_db_instance" "sqlserver" {
  identifier     = "${var.name_prefix}-sqlserver"
  engine         = "sqlserver-se"
  engine_version = var.sqlserver_engine_version
  instance_class = var.rds_instance_class
  license_model  = "license-included"

  allocated_storage     = var.rds_allocated_storage
  max_allocated_storage = var.rds_max_allocated_storage
  storage_type          = "gp3"
  storage_encrypted     = true
  kms_key_id            = var.kms_key_arn

  username = var.db_master_username
  password = var.db_master_password

  db_subnet_group_name   = aws_db_subnet_group.this.name
  vpc_security_group_ids = [var.rds_security_group_id]
  multi_az               = var.multi_az
  publicly_accessible    = false

  # Backups (§15): retention is independent of the 10-day audit policy.
  backup_retention_period   = var.backup_retention_days
  backup_window             = var.backup_window
  maintenance_window        = var.maintenance_window
  copy_tags_to_snapshot     = true
  delete_automated_backups  = false
  deletion_protection       = var.deletion_protection
  skip_final_snapshot       = var.skip_final_snapshot
  final_snapshot_identifier = var.skip_final_snapshot ? null : "${var.name_prefix}-sqlserver-final"

  # Point-in-time recovery is inherent to automated backups when retention > 0.
  performance_insights_enabled    = true
  enabled_cloudwatch_logs_exports = ["error"]

  tags = merge(var.tags, { Name = "${var.name_prefix}-sqlserver" })
}

# ---- ElastiCache (Redis / Valkey) ----

resource "aws_elasticache_subnet_group" "this" {
  name       = "${var.name_prefix}-cache-subnets"
  subnet_ids = var.private_subnet_ids
  tags       = var.tags
}

resource "aws_elasticache_replication_group" "this" {
  replication_group_id = "${var.name_prefix}-cache"
  description          = "${var.name_prefix} distributed cache"
  engine               = var.cache_engine
  engine_version       = var.cache_engine_version
  node_type            = var.cache_node_type
  num_cache_clusters   = var.cache_num_nodes
  port                 = 6379

  subnet_group_name  = aws_elasticache_subnet_group.this.name
  security_group_ids = [var.redis_security_group_id]

  at_rest_encryption_enabled = true
  transit_encryption_enabled = true
  automatic_failover_enabled = var.cache_num_nodes > 1
  multi_az_enabled           = var.cache_num_nodes > 1

  snapshot_retention_limit = var.cache_snapshot_retention_days

  tags = merge(var.tags, { Name = "${var.name_prefix}-cache" })
}
