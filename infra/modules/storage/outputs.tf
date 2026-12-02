output "assets_bucket_name" {
  value = aws_s3_bucket.assets.bucket
}

output "assets_bucket_arn" {
  value = aws_s3_bucket.assets.arn
}

output "frontend_bucket_names" {
  value = { for k, b in aws_s3_bucket.frontend : k => b.bucket }
}

output "frontend_bucket_arns" {
  value = { for k, b in aws_s3_bucket.frontend : k => b.arn }
}

output "frontend_buckets" {
  description = "Map of app => { bucket_name, bucket_arn, domain_name } for the CDN module."
  value = {
    for k, b in aws_s3_bucket.frontend : k => {
      bucket_name = b.bucket
      bucket_arn  = b.arn
      domain_name = b.bucket_regional_domain_name
    }
  }
}
