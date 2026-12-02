variable "name_prefix" { type = string }
variable "kms_key_arn" { type = string }

variable "frontend_app_names" {
  description = "Short names of the frontend apps that get a hosting bucket."
  type        = list(string)
  default     = ["super-admin", "client", "dealer", "designer", "end-user"]
}

variable "temp_prefix" {
  description = "Key prefix of uploads awaiting commit (Storage:S3:TempPrefix)."
  type        = string
  default     = "tmp"
}

variable "temp_expiration_days" {
  description = "Uncommitted uploads are deleted after this many days."
  type        = number
  default     = 1
}

variable "cors_allowed_origins" {
  description = "Browser origins allowed to PUT presigned uploads and GET presigned downloads (the frontend domains)."
  type        = list(string)
  default     = []
}

variable "cors_max_age_seconds" {
  type    = number
  default = 3600
}

variable "tags" {
  type    = map(string)
  default = {}
}
