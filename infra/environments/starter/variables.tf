variable "product" {
  description = "Product name, the first part of every resource name."
  type        = string
  default     = "dekovino"
}

variable "environment" {
  type    = string
  default = "starter"
}

variable "region" {
  type    = string
  default = "ap-south-1"
}

variable "vpc_cidr" {
  type    = string
  default = "10.40.0.0/16"
}

variable "app_environment" {
  description = "ASPNETCORE_ENVIRONMENT of the API and the worker: Production for the live site, Staging for a trial (Swagger on)."
  type        = string
  default     = "Production"
  validation {
    condition     = contains(["Production", "Staging"], var.app_environment)
    error_message = "Use Production or Staging."
  }
}

variable "domain_name" {
  description = "The site's domain (e.g. dekovino.in). Empty: <server-ip>.sslip.io, which works with HTTPS straight away."
  type        = string
  default     = ""
}

variable "hosted_zone_id" {
  description = "Route 53 zone of domain_name: the domain and www. are pointed at the server. Empty: add the A records at your DNS provider."
  type        = string
  default     = ""
}

variable "sample_data_password" {
  description = "Staging only: load the approved prototype's data (clients, brands, products with photos, e-catalogue PDFs, rooms, orders, accounts) into the empty database, with this password for every sample account. At least 12 characters with an upper-case and a lower-case letter, a digit and a symbol. Empty: no sample data."
  type        = string
  default     = ""
  sensitive   = true

  validation {
    condition = var.sample_data_password == "" || (
      length(var.sample_data_password) >= 12 && can(regex("[A-Z]", var.sample_data_password)) && can(regex("[a-z]", var.sample_data_password))
      && can(regex("[0-9]", var.sample_data_password)) && can(regex("[^A-Za-z0-9]", var.sample_data_password))
    )
    error_message = "Use at least 12 characters with an upper-case and a lower-case letter, a digit and a symbol."
  }
}

variable "customer_test_otp" {
  description = "Staging only: a fixed 6-digit sign-in code for every customer mobile, to test before SMS (MSG91 with DLT) is set up. Ignored unless app_environment is Staging; leave empty on the live site."
  type        = string
  default     = ""

  validation {
    condition     = can(regex("^([0-9]{6})?$", var.customer_test_otp))
    error_message = "Use 6 digits, or leave it empty."
  }
}

variable "notifications_delivery_enabled" {
  description = "Send the queued notifications (emails, SMS, WhatsApp) through the providers in app_settings. Off by default: notices are queued and shown in the apps, but nothing leaves the server. Turn on once the email account is set (see docs/guides/staging-email.md)."
  type        = bool
  default     = false
}

variable "acme_email" {
  description = "Email Let's Encrypt writes to about the site's certificate (expiry problems)."
  type        = string
  validation {
    condition     = can(regex("^[^@[:space:]]+@[^@[:space:]]+\\.[^@[:space:]]+$", var.acme_email))
    error_message = "Give a real email address for Let's Encrypt."
  }
}

variable "server_instance_type" {
  description = "t3a.medium: 2 vCPU, 4 GB, about $18/month in ap-south-1. t3a.large (8 GB, about $36) when it gets busy."
  type        = string
  default     = "t3a.medium"
}

variable "server_disk_gb" {
  type    = number
  default = 30
}

variable "postgres_engine_version" {
  type    = string
  default = "17"
}

variable "db_instance_class" {
  description = "db.t4g.micro (2 vCPU burst, 1 GB) about $15/month; db.t4g.small (2 GB) about $30."
  type        = string
  default     = "db.t4g.micro"
}

variable "db_allocated_storage" {
  type    = number
  default = 20
}

variable "db_max_allocated_storage" {
  description = "Storage grows by itself up to this many GB."
  type        = number
  default     = 100
}

variable "db_backup_retention_days" {
  type    = number
  default = 7
}

variable "deletion_protection" {
  description = "Protects the database (and keeps a final snapshot) and the image repositories. Turn off only to tear a trial down."
  type        = bool
  default     = true
}

variable "log_retention_days" {
  type    = number
  default = 14
}

variable "app_settings" {
  description = "Non-secret provider settings (payments, email, SMS, WhatsApp, admin contact); see modules/app-config/variables.tf."
  type        = any
  default     = {}
}

variable "alert_emails" {
  description = "Who gets the alarm emails (each address confirms the subscription once)."
  type        = list(string)
  default     = []
}
