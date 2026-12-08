output "alb_dns_name" {
  value = module.ecs.alb_dns_name
}

output "api_ecr_repository_url" {
  value = module.ecs.api_ecr_repository_url
}

output "worker_ecr_repository_url" {
  value = module.ecs.worker_ecr_repository_url
}

output "assets_bucket_name" {
  value = module.storage.assets_bucket_name
}

output "frontend_bucket_names" {
  value = module.storage.frontend_bucket_names
}

output "rds_address" {
  value = module.data.rds_address
}

output "redis_primary_endpoint" {
  value = module.data.redis_primary_endpoint
}

output "cloudfront_domains" {
  value = module.cdn.distribution_domain_names
}

output "alerts_topic_arn" {
  value = module.observability.alerts_topic_arn
}

output "api_url" {
  description = "The API's public URL (the web apps' VITE_API_BASE_URL; Razorpay webhook: <api_url>/api/payments/webhook)."
  value       = local.api_url
}

output "app_urls" {
  description = "Web app name => its public URL."
  value       = { for app, domain in module.cdn.distribution_domain_names : app => "https://${try(local.app_hostnames[app][0], domain)}" }
}

output "cloudfront_distribution_ids" {
  value = module.cdn.distribution_ids
}

output "ecs_cluster_name" {
  value = module.ecs.cluster_name
}

output "api_service_name" {
  value = module.ecs.api_service_name
}

output "worker_service_name" {
  value = module.ecs.worker_service_name
}

output "api_task_definition_family" {
  value = module.ecs.api_task_definition_family
}

output "migration_network" {
  description = "Subnets and security group for the one-off migration task."
  value = {
    subnets         = module.ecs.private_subnet_ids
    security_groups = [module.ecs.api_security_group_id]
  }
}

output "providers_secret_name" {
  description = "Put the real provider credentials in this secret (scripts/aws/set-provider-secrets.sh)."
  value       = module.app_config.providers_secret_name
}
