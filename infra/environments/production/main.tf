#
# Dev environment composition. Wires the modules together. Staging/production use
# the same modules with different variable values (sizes, HA, retention).
#
# Usage:
#   cd infra/environments/dev
#   terraform init
#   terraform plan  -var-file=dev.tfvars
#   terraform apply -var-file=dev.tfvars
#

terraform {
  required_version = ">= 1.9.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.70"
    }
  }

  # Remote state (bucket/table created out-of-band or in a bootstrap stack).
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

locals {
  name_prefix = "${var.product}-${var.environment}"
  tags = {
    Product     = var.product
    Environment = var.environment
    ManagedBy   = "terraform"
  }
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

# ---- Secrets (values set out-of-band; Terraform manages the containers) ----
resource "aws_secretsmanager_secret" "jwt_signing_key" {
  name       = "${local.name_prefix}/jwt-signing-key"
  kms_key_id = aws_kms_key.main.arn
  tags       = local.tags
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
  rds_instance_class        = "db.r6i.xlarge"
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

module "ecs" {
  source                   = "../../modules/ecs"
  name_prefix              = local.name_prefix
  vpc_id                   = module.network.vpc_id
  public_subnet_ids        = module.network.public_subnet_ids
  private_subnet_ids       = module.network.private_subnet_ids
  alb_security_group_id    = module.network.alb_security_group_id
  ecs_security_group_id    = module.network.ecs_security_group_id
  worker_security_group_id = module.network.worker_security_group_id
  certificate_arn          = var.certificate_arn
  kms_key_arn              = aws_kms_key.main.arn
  assets_bucket_arn        = module.storage.assets_bucket_arn
  image_tag                = var.image_tag

  secret_arns = [
    module.data.db_master_secret_arn,
    aws_secretsmanager_secret.jwt_signing_key.arn,
  ]
  container_secrets = [
    { name = "Jwt__SigningKey", value_from = aws_secretsmanager_secret.jwt_signing_key.arn },
    # The app adds Database__Password to every connection string at startup.
    { name = "Database__Password", value_from = "${module.data.db_master_secret_arn}:password::" },
  ]

  api_environment = merge(local.cors_environment, {
    ASPNETCORE_ENVIRONMENT                  = "Production"
    ConnectionStrings__SuperAdminDb         = "Server=${module.data.rds_address},1433;Database=Dekovino;User Id=${module.data.db_master_username};TrustServerCertificate=True;"
    Redis__ConnectionString                 = "${module.data.redis_primary_endpoint}:6379,ssl=true"
    Storage__S3__BucketName                 = module.storage.assets_bucket_name
    Storage__S3__PublicBaseUrl              = "https://${module.cdn.assets_domain_name}"
    OpenApi__Enabled                        = "false"
    Api__ForwardedHeaders__KnownNetworks__0 = var.vpc_cidr
  })
  worker_environment = {
    ASPNETCORE_ENVIRONMENT          = "Production"
    ConnectionStrings__HangfireDb   = "Server=${module.data.rds_address},1433;Database=Dekovino_Hangfire;User Id=${module.data.db_master_username};TrustServerCertificate=True;"
    ConnectionStrings__SuperAdminDb = "Server=${module.data.rds_address},1433;Database=Dekovino;User Id=${module.data.db_master_username};TrustServerCertificate=True;"
    Storage__S3__BucketName         = module.storage.assets_bucket_name
    Backup__Enabled                 = "true"
    Backup__DbInstanceIdentifier    = module.data.rds_instance_id
  }

  api_cpu              = 1024
  api_memory           = 2048
  api_desired_count    = 3
  worker_desired_count = 2
  tags                 = local.tags
}

module "cdn" {
  source           = "../../modules/cdn"
  name_prefix      = local.name_prefix
  frontend_buckets = module.storage.frontend_buckets
  assets_bucket    = module.storage.assets_bucket
  price_class      = "PriceClass_All"
  tags             = local.tags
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
  allowed_origins = concat(
    [for domain in values(module.cdn.distribution_domain_names) : "https://${domain}"],
    var.extra_allowed_origins,
  )
  cors_environment = { for i, origin in local.allowed_origins : "Api__AllowedOrigins__${i}" => origin }
}
