#
# Production environment: wires the modules together. dev, staging and production use the same
# modules with different sizes; docs/guides/aws-deployment.md is the step-by-step runbook.
#
# Usage:
#   cd infra/environments/production
#   terraform init -backend-config=backend.hcl
#   terraform plan  -var-file=production.tfvars
#   terraform apply -var-file=production.tfvars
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

  # Remote state (bucket created by scripts/aws/bootstrap-state.sh).
  backend "s3" {
    key          = "production/terraform.tfstate"
    encrypt      = true
    use_lockfile = true
  }
}

provider "aws" {
  region = var.region
  default_tags {
    tags = local.tags
  }
}

# CloudFront only accepts certificates from us-east-1.
provider "aws" {
  alias  = "us_east_1"
  region = "us-east-1"
  default_tags {
    tags = local.tags
  }
}

locals {
  name_prefix = "${var.product}-${var.environment}"
  tags = {
    Product     = var.product
    Environment = var.environment
    ManagedBy   = "terraform"
  }

  # Custom domain (optional): api.<domain>, admin., client., designer., the storefront at
  # <domain> and www., and media. for public files. Without one, the AWS hostnames are used.
  custom_domain  = var.domain_name != ""
  api_hostname   = local.custom_domain ? "api.${var.domain_name}" : ""
  media_hostname = local.custom_domain ? "media.${var.domain_name}" : ""
  app_hostnames = local.custom_domain ? {
    "super-admin" = ["admin.${var.domain_name}"]
    "client"      = ["client.${var.domain_name}"]
    "designer"    = ["designer.${var.domain_name}"]
    "end-user"    = [var.domain_name, "www.${var.domain_name}"]
  } : {}
  api_url = local.custom_domain ? "https://${local.api_hostname}" : "https://${module.ecs.alb_dns_name}"

  # TLS required (RDS PostgreSQL enforces it); the password comes from Database__Password.
  connection_string = "Host=${module.data.rds_address};Port=5432;Database=Dekovino;Username=${module.data.db_master_username};SSL Mode=Require;"
  hangfire_string   = "Host=${module.data.rds_address};Port=5432;Database=Dekovino_Hangfire;Username=${module.data.db_master_username};SSL Mode=Require;"
}

# ---- KMS key for encryption at rest (RDS, S3, ECR, secrets) ----
resource "aws_kms_key" "main" {
  description             = "${local.name_prefix} encryption key"
  deletion_window_in_days = 7
  enable_key_rotation     = true
  tags                    = local.tags
}

resource "aws_kms_alias" "main" {
  name          = "alias/${local.name_prefix}"
  target_key_id = aws_kms_key.main.key_id
}

module "network" {
  source             = "../../modules/network"
  name_prefix        = local.name_prefix
  vpc_cidr           = var.vpc_cidr
  availability_zones = var.availability_zones
  single_nat_gateway = false # production: one NAT per AZ (HA)
  tags               = local.tags
}

module "storage" {
  source               = "../../modules/storage"
  name_prefix          = local.name_prefix
  kms_key_arn          = aws_kms_key.main.arn
  cors_allowed_origins = local.allowed_origins
  tags                 = local.tags
}

module "data" {
  source                  = "../../modules/data"
  name_prefix             = local.name_prefix
  private_subnet_ids      = module.network.private_subnet_ids
  rds_security_group_id   = module.network.rds_security_group_id
  redis_security_group_id = module.network.redis_security_group_id
  kms_key_arn             = aws_kms_key.main.arn

  # Production sizing: HA, protected, longer backups.
  rds_instance_class        = "db.m7g.large"
  rds_allocated_storage     = 100
  rds_max_allocated_storage = 500
  multi_az                  = true
  deletion_protection       = true
  skip_final_snapshot       = false
  backup_retention_days     = 30
  cache_node_type           = "cache.r6g.large"
  cache_num_nodes           = 2
  tags                      = local.tags
}

module "certificates" {
  count  = local.custom_domain ? 1 : 0
  source = "../../modules/domain-certificates"
  providers = {
    aws           = aws
    aws.us_east_1 = aws.us_east_1
  }
  hosted_zone_id = var.hosted_zone_id
  api_hostname   = local.api_hostname
  cdn_hostnames  = concat(flatten(values(local.app_hostnames)), [local.media_hostname])
  tags           = local.tags
}

# ---- Provider secrets (dummy until set), the JWT key and the shared app settings ----
module "app_config" {
  source                  = "../../modules/app-config"
  name_prefix             = local.name_prefix
  kms_key_arn             = aws_kms_key.main.arn
  region                  = var.region
  redis_connection_string = module.data.redis_connection_string
  assets_kms_key_arn      = aws_kms_key.main.arn
  jwt_issuer              = local.api_url
  settings                = var.app_settings
  tags                    = local.tags
}

module "ecs" {
  source                   = "../../modules/ecs"
  name_prefix              = local.name_prefix
  vpc_id                   = module.network.vpc_id
  public_subnet_ids        = module.network.public_subnet_ids
  private_subnet_ids       = module.network.private_subnet_ids
  alb_security_group_id    = module.network.alb_security_group_id
  ecs_security_group_id    = module.network.ecs_security_group_id
  worker_security_group_id = module.network.worker_security_group_id
  certificate_arn          = local.custom_domain ? module.certificates[0].api_certificate_arn : var.certificate_arn
  kms_key_arn              = aws_kms_key.main.arn
  assets_bucket_arn        = module.storage.assets_bucket_arn
  image_tag                = var.image_tag

  secret_arns = concat([module.data.db_master_secret_arn], module.app_config.secret_arns)

  container_secrets = concat(
    # The app adds Database__Password to every connection string at startup.
    [{ name = "Database__Password", value_from = "${module.data.db_master_secret_arn}:password::" }],
    module.app_config.container_secrets,
  )

  api_environment = merge(local.cors_environment, module.app_config.environment, {
    ASPNETCORE_ENVIRONMENT                  = "Production"
    ConnectionStrings__Default              = local.connection_string
    ConnectionStrings__HangfireDb           = local.hangfire_string
    Storage__S3__BucketName                 = module.storage.assets_bucket_name
    Storage__S3__PublicBaseUrl              = local.custom_domain ? "https://${local.media_hostname}" : "https://${module.cdn.assets_domain_name}"
    OpenApi__Enabled                        = "false"
    Api__ForwardedHeaders__KnownNetworks__0 = var.vpc_cidr
  })

  worker_environment = merge(module.app_config.environment, {
    ASPNETCORE_ENVIRONMENT        = "Production"
    ConnectionStrings__HangfireDb = local.hangfire_string
    ConnectionStrings__Default    = local.connection_string
    Storage__S3__BucketName       = module.storage.assets_bucket_name
    Backup__Enabled               = "true"
    Backup__DbInstanceIdentifier  = module.data.rds_instance_id
  })

  api_cpu              = 1024
  api_memory           = 2048
  api_desired_count    = 3
  api_max_count        = 10
  worker_desired_count = 2
  tags                 = local.tags
}

module "cdn" {
  source              = "../../modules/cdn"
  name_prefix         = local.name_prefix
  frontend_buckets    = module.storage.frontend_buckets
  assets_bucket       = module.storage.assets_bucket
  price_class         = "PriceClass_All"
  acm_certificate_arn = local.custom_domain ? module.certificates[0].cdn_certificate_arn : null
  app_aliases         = local.app_hostnames
  assets_aliases      = local.custom_domain ? [local.media_hostname] : []
  tags                = local.tags
}

module "dns" {
  count          = local.custom_domain ? 1 : 0
  source         = "../../modules/domain-records"
  hosted_zone_id = var.hosted_zone_id
  api_hostname   = local.api_hostname
  alb_dns_name   = module.ecs.alb_dns_name
  alb_zone_id    = module.ecs.alb_zone_id
  cdn_records    = merge(local.app_records, { (local.media_hostname) = module.cdn.assets_domain_name })
}

module "observability" {
  source                     = "../../modules/observability"
  name_prefix                = local.name_prefix
  kms_key_arn                = aws_kms_key.main.arn
  alert_emails               = var.alert_emails
  alb_arn_suffix             = module.ecs.alb_arn_suffix
  ecs_cluster_name           = module.ecs.cluster_name
  api_service_name           = module.ecs.api_service_name
  api_min_running_tasks      = 2
  rds_instance_id            = module.data.rds_instance_id
  redis_replication_group_id = module.data.redis_replication_group_id
  api_log_group_name         = module.ecs.api_log_group_name
  worker_log_group_name      = module.ecs.worker_log_group_name
  tags                       = local.tags
}

# ---- CORS: the API accepts browser calls only from the deployed frontends ----
locals {
  app_records = {
    for pair in flatten([for app, hosts in local.app_hostnames : [for host in hosts : { host = host, app = app }]]) :
    pair.host => module.cdn.distribution_domain_names[pair.app]
  }
  allowed_origins = concat(
    [for domain in values(module.cdn.distribution_domain_names) : "https://${domain}"],
    [for host in flatten(values(local.app_hostnames)) : "https://${host}"],
    var.extra_allowed_origins,
  )
  cors_environment = { for i, origin in local.allowed_origins : "Api__AllowedOrigins__${i}" => origin }
}
