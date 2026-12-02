output "distribution_domain_names" {
  description = "Map of app name => CloudFront domain name."
  value       = { for k, d in aws_cloudfront_distribution.this : k => d.domain_name }
}

output "distribution_ids" {
  value = { for k, d in aws_cloudfront_distribution.this : k => d.id }
}

output "assets_domain_name" {
  description = "Domain serving public files (Storage__S3__PublicBaseUrl)."
  value       = aws_cloudfront_distribution.assets.domain_name
}
