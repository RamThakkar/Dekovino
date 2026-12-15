variable "name_prefix" { type = string }
variable "kms_key_arn" { type = string }
variable "region" { type = string }

variable "secret_recovery_days" {
  description = "Days a deleted secret can still be restored (7-30), or 0 to delete it at once (staging)."
  type        = number
  default     = 30
}

variable "redis_connection_string" {
  description = "StackExchange.Redis connection string with the auth token (kept in the generated secret)."
  type        = string
  sensitive   = true
}

variable "assets_kms_key_arn" {
  description = "KMS key for private uploads (Storage:S3:KmsKeyId)."
  type        = string
}

variable "jwt_issuer" {
  description = "Token issuer, usually the API's public URL."
  type        = string
}

variable "settings" {
  description = <<-EOT
    Non-secret provider settings (plain task environment). Every field has a placeholder
    default; set the real values in <env>.tfvars (see the tfvars example and
    docs/guides/aws-deployment.md). Providers: payments Razorpay or None; email Smtp, Ses,
    Log or None; SMS Msg91, Gupshup, Sns, Log or None; WhatsApp Msg91, Meta, Log or None.
    Secrets go in the "<prefix>/providers" secret instead.
  EOT
  type = object({
    payments_provider          = optional(string, "Razorpay")
    merchant_name              = optional(string, "Dekovino")
    email_provider             = optional(string, "Smtp")
    email_from_address         = optional(string, "no-reply@dekovino.example")
    email_from_name            = optional(string, "Dekovino")
    smtp_host                  = optional(string, "smtp.gmail.com")
    smtp_port                  = optional(number, 587)
    sms_provider               = optional(string, "Msg91")
    sms_sender_id              = optional(string, "DKVINO")
    sms_dlt_entity_id          = optional(string, "1000000000000000000")
    sms_dlt_template_id        = optional(string, "1000000000000000001")
    msg91_flow_id              = optional(string, "dummy-flow-id")
    msg91_sms_flows            = optional(map(string), {})
    whatsapp_provider          = optional(string, "Msg91")
    whatsapp_integrated_number = optional(string, "919000000000")
    whatsapp_namespace         = optional(string, "dummy_namespace")
    whatsapp_phone_number_id   = optional(string, "")
    admin_contact_email        = optional(string, "admin@dekovino.example")
    admin_contact_mobile       = optional(string, "")
    seed_admin_email           = optional(string, "admin@dekovino.example")
  })
  default = {}
}

variable "tags" {
  type    = map(string)
  default = {}
}
