output "site_url" {
  description = "The site: / storefront, /admin/, /client/, /designer/; the API under /api (Razorpay webhook: <site_url>/api/payments/webhook)."
  value       = local.site_url
}

output "server_ip" {
  description = "The server's fixed IP. With your own DNS provider, point <domain> and www.<domain> here (A records)."
  value       = aws_eip.server.public_ip
}

output "server_instance_id" {
  description = "For Session Manager: aws ssm start-session --target <id>."
  value       = aws_instance.server.id
}

output "releases_bucket" {
  value = aws_s3_bucket.releases.bucket
}

output "assets_bucket" {
  value = aws_s3_bucket.assets.bucket
}

output "media_url" {
  description = "Public files (product images, banners) through CloudFront."
  value       = "https://${aws_cloudfront_distribution.assets.domain_name}"
}

output "rds_address" {
  value = aws_db_instance.postgres.address
}

output "providers_secret_name" {
  description = "Put the real provider credentials here (scripts/aws/set-provider-secrets.sh starter)."
  value       = module.app_config.providers_secret_name
}

output "alerts_topic_arn" {
  value = aws_sns_topic.alerts.arn
}
