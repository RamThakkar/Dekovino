output "secret_arns" {
  description = "Secrets the ECS execution role may read."
  value       = [aws_secretsmanager_secret.providers.arn, aws_secretsmanager_secret.generated.arn]
}

output "container_secrets" {
  description = "ECS container secrets: { name, value_from } per setting."
  value       = local.container_secrets
}

output "environment" {
  description = "Plain settings shared by the API and the worker."
  value       = merge(local.environment, local.sms_flow_environment)
}

output "providers_secret_name" {
  value = aws_secretsmanager_secret.providers.name
}
