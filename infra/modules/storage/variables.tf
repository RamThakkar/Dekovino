variable "name_prefix" { type = string }
variable "kms_key_arn" { type = string }

variable "frontend_app_names" {
  description = "Short names of the frontend apps that get a hosting bucket."
  type        = list(string)
  default     = ["super-admin", "client", "dealer", "designer", "end-user"]
}

variable "tags" {
  type    = map(string)
  default = {}
}
