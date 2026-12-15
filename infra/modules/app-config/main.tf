#
# The application's configuration on AWS:
#
# - "<prefix>/providers": the provider credentials (Razorpay, Gmail SMTP, MSG91 / Gupshup,
#   WhatsApp) and the first admin's password. Terraform creates it with DUMMY values so the
#   stack starts; put the real values in with scripts/aws/set-provider-secrets.sh (or the
#   console). Terraform never overwrites them afterwards (ignore_changes).
# - "<prefix>/generated": values Terraform owns (the JWT signing key, the Redis connection
#   string with its auth token).
#
# The ECS tasks read each JSON key as an environment variable (ASP.NET Core "__" names).
#

terraform {
  required_version = ">= 1.9.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.70"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.6"
    }
  }
}

locals {
  # JSON key in "<prefix>/providers" => the setting it fills.
  provider_secret_keys = {
    RazorpayKeyId           = ["Payments__Razorpay__KeyId"]
    RazorpayKeySecret       = ["Payments__Razorpay__KeySecret"]
    RazorpayWebhookSecret   = ["Payments__Razorpay__WebhookSecret"]
    SmtpUserName            = ["Messaging__Email__Smtp__UserName"]
    SmtpPassword            = ["Messaging__Email__Smtp__Password"]
    Msg91AuthKey            = ["Messaging__Sms__Msg91__AuthKey", "Messaging__WhatsApp__Msg91__AuthKey"]
    GupshupUserId           = ["Messaging__Sms__Gupshup__UserId"]
    GupshupPassword         = ["Messaging__Sms__Gupshup__Password"]
    MetaWhatsAppAccessToken = ["Messaging__WhatsApp__AccessToken"]
    SeedAdminPassword       = ["IdentityTokens__SeedAdminPassword"]
  }

  # Placeholders: valid-looking but fake, so the API passes its start-up checks.
  dummy_provider_secrets = {
    RazorpayKeyId           = "rzp_test_DUMMYKEYID0000"
    RazorpayKeySecret       = "dummy-razorpay-key-secret"
    RazorpayWebhookSecret   = "dummy-razorpay-webhook-secret"
    SmtpUserName            = "no-reply@dekovino.example"
    SmtpPassword            = "dummy-gmail-app-password"
    Msg91AuthKey            = "dummy-msg91-auth-key"
    GupshupUserId           = "2000000000"
    GupshupPassword         = "dummy-gupshup-password"
    MetaWhatsAppAccessToken = "dummy-meta-access-token"
    SeedAdminPassword       = "Change-Me-Now-2026!"
  }

  generated_secret_keys = {
    JwtSigningKey         = ["Jwt__SigningKey"]
    RedisConnectionString = ["Redis__ConnectionString"]
  }
}

resource "aws_secretsmanager_secret" "providers" {
  name                    = "${var.name_prefix}/providers"
  recovery_window_in_days = var.secret_recovery_days
  description             = "Provider credentials (Razorpay, SMTP, MSG91/Gupshup, WhatsApp) and the first admin's password. Values set out of band."
  kms_key_id              = var.kms_key_arn
  tags                    = var.tags
}

resource "aws_secretsmanager_secret_version" "providers" {
  secret_id     = aws_secretsmanager_secret.providers.id
  secret_string = jsonencode(local.dummy_provider_secrets)

  # Real values are put in after the first apply; never reset them to the dummies.
  lifecycle {
    ignore_changes = [secret_string]
  }
}

resource "random_password" "jwt" {
  length  = 64
  special = false
}

resource "aws_secretsmanager_secret" "generated" {
  name                    = "${var.name_prefix}/generated"
  recovery_window_in_days = var.secret_recovery_days
  description             = "Values Terraform generates: JWT signing key, Redis connection string."
  kms_key_id              = var.kms_key_arn
  tags                    = var.tags
}

resource "aws_secretsmanager_secret_version" "generated" {
  secret_id = aws_secretsmanager_secret.generated.id
  secret_string = jsonencode({
    JwtSigningKey         = random_password.jwt.result
    RedisConnectionString = var.redis_connection_string
  })
}

locals {
  container_secrets = concat(
    flatten([for key, names in local.provider_secret_keys : [
      for name in names : { name = name, value_from = "${aws_secretsmanager_secret.providers.arn}:${key}::" }
    ]]),
    flatten([for key, names in local.generated_secret_keys : [
      for name in names : { name = name, value_from = "${aws_secretsmanager_secret.generated.arn}:${key}::" }
    ]]),
  )

  environment = {
    Payments__Provider                           = var.settings.payments_provider
    Payments__Razorpay__MerchantName             = var.settings.merchant_name
    Messaging__Email__Provider                   = var.settings.email_provider
    Messaging__Email__FromAddress                = var.settings.email_from_address
    Messaging__Email__FromName                   = var.settings.email_from_name
    Messaging__Email__Smtp__Host                 = var.settings.smtp_host
    Messaging__Email__Smtp__Port                 = tostring(var.settings.smtp_port)
    Messaging__Sms__Provider                     = var.settings.sms_provider
    Messaging__Sms__SenderId                     = var.settings.sms_sender_id
    Messaging__Sms__DltEntityId                  = var.settings.sms_dlt_entity_id
    Messaging__Sms__DltTemplateId                = var.settings.sms_dlt_template_id
    Messaging__Sms__Msg91__FlowId                = var.settings.msg91_flow_id
    Messaging__WhatsApp__Provider                = var.settings.whatsapp_provider
    Messaging__WhatsApp__Msg91__IntegratedNumber = var.settings.whatsapp_integrated_number
    Messaging__WhatsApp__Msg91__Namespace        = var.settings.whatsapp_namespace
    Messaging__WhatsApp__PhoneNumberId           = var.settings.whatsapp_phone_number_id
    Notifications__AdminContact__Email           = var.settings.admin_contact_email
    Notifications__AdminContact__Mobile          = var.settings.admin_contact_mobile
    IdentityTokens__SeedAdminEmail               = var.settings.seed_admin_email
    Jwt__Issuer                                  = var.jwt_issuer
    Storage__S3__SigningRegion                   = var.region
    Storage__S3__KmsKeyId                        = var.assets_kms_key_arn
  }

  # One MSG91 flow id per SMS template name (docs/guides/msg91-templates.md).
  sms_flow_environment = { for name, flow in var.settings.msg91_sms_flows : "Messaging__Sms__Msg91__Flows__${name}" => flow }
}
