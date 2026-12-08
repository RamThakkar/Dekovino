output "rds_endpoint" {
  value = aws_db_instance.sqlserver.endpoint
}

output "rds_address" {
  value = aws_db_instance.sqlserver.address
}

output "rds_instance_id" {
  value = aws_db_instance.sqlserver.identifier
}

output "redis_replication_group_id" {
  value = aws_elasticache_replication_group.this.replication_group_id
}

output "redis_primary_endpoint" {
  value = aws_elasticache_replication_group.this.primary_endpoint_address
}

output "redis_reader_endpoint" {
  value = aws_elasticache_replication_group.this.reader_endpoint_address
}

output "db_master_username" {
  value = aws_db_instance.sqlserver.username
}

output "db_master_secret_arn" {
  description = "RDS-managed Secrets Manager secret (JSON with username and password)."
  value       = aws_db_instance.sqlserver.master_user_secret[0].secret_arn
}

output "redis_auth_token" {
  value     = random_password.redis_auth.result
  sensitive = true
}

output "redis_connection_string" {
  description = "StackExchange.Redis connection string (TLS + AUTH)."
  value       = "${aws_elasticache_replication_group.this.primary_endpoint_address}:6379,ssl=true,password=${random_password.redis_auth.result},abortConnect=false"
  sensitive   = true
}
