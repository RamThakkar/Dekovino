output "distribution_domain_names" {
  description = "Map of app name => CloudFront domain name."
  value       = { for k, d in aws_cloudfront_distribution.this : k => d.domain_name }
}

output "distribution_ids" {
  value = { for k, d in aws_cloudfront_distribution.this : k => d.id }
}
