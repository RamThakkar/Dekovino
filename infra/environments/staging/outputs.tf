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
