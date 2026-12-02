variable "name_prefix" {
  description = "Prefix for all resource names (e.g. acme-prod)."
  type        = string
}

variable "vpc_cidr" {
  description = "CIDR block for the VPC."
  type        = string
  default     = "10.0.0.0/16"
}

variable "availability_zones" {
  description = "AZs to spread subnets across."
  type        = list(string)
}

variable "single_nat_gateway" {
  description = "Use one NAT gateway (cheaper, dev) vs one per AZ (HA, prod)."
  type        = bool
  default     = false
}

variable "tags" {
  description = "Common tags applied to all resources."
  type        = map(string)
  default     = {}
}
