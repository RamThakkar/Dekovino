output "cluster_name" {
  value = aws_ecs_cluster.this.name
}

output "alb_dns_name" {
  value = aws_lb.this.dns_name
}

output "alb_zone_id" {
  value = aws_lb.this.zone_id
}

output "alb_arn_suffix" {
  value = aws_lb.this.arn_suffix
}

output "api_ecr_repository_url" {
  value = aws_ecr_repository.api.repository_url
}

output "worker_ecr_repository_url" {
  value = aws_ecr_repository.worker.repository_url
}

output "api_service_name" {
  value = aws_ecs_service.api.name
}

output "worker_service_name" {
  value = aws_ecs_service.worker.name
}

output "api_log_group_name" {
  value = aws_cloudwatch_log_group.api.name
}

output "worker_log_group_name" {
  value = aws_cloudwatch_log_group.worker.name
}

output "cluster_arn" {
  value = aws_ecs_cluster.this.arn
}

output "api_task_definition_family" {
  description = "The API task definition family; the deploy's migration task runs it with the command \"migrate\"."
  value       = aws_ecs_task_definition.api.family
}

output "api_security_group_id" {
  value = var.ecs_security_group_id
}

output "private_subnet_ids" {
  value = var.private_subnet_ids
}

output "web_acl_arn" {
  value = var.enable_waf ? aws_wafv2_web_acl.api[0].arn : null
}
