#
# Starter environment: the whole platform for well under $100 a month, until traffic needs
# the ECS environments (dev, staging, production). docs/guides/aws-deployment.md has the
# runbook ("Low-cost starter").
#
#   - one EC2 server (Docker): the API, the worker, Redis and Caddy. Caddy serves the four web
#     apps on one address (/ storefront, /admin/, /client/, /designer/), sends /api to the
#     API and gets a free Let's Encrypt certificate itself.
#   - RDS for PostgreSQL (private, encrypted, daily backups with point-in-time restore).
#   - S3 for uploaded files, with CloudFront in front of the public ones (product images).
#   - no NAT gateway, load balancer, ElastiCache or ECS: those are most of the bigger bill.
#
# Usage:
#   cd infra/environments/starter
#   terraform init -backend-config=backend.hcl
#   terraform apply -var-file=starter.tfvars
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

  # Remote state (bucket created by scripts/aws/bootstrap-state.sh starter).
  backend "s3" {
    key          = "starter/terraform.tfstate"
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

data "aws_caller_identity" "current" {}

locals {
  name_prefix = "${var.product}-${var.environment}"
  tags = {
    Product     = var.product
    Environment = var.environment
    ManagedBy   = "terraform"
  }

  # The site's address. Without a domain, sslip.io turns the server's fixed IP into a name
  # (13-234-1-2.sslip.io) that Let's Encrypt can issue a certificate for.
  site_host = var.domain_name != "" ? var.domain_name : "${replace(aws_eip.server.public_ip, ".", "-")}.sslip.io"
  site_url  = "https://${local.site_host}"
  origins   = concat([local.site_url], var.domain_name != "" ? ["https://www.${var.domain_name}"] : [])

  # TLS required (RDS PostgreSQL enforces it); the password comes from Database__Password.
  connection_string = "Host=${aws_db_instance.postgres.address};Port=5432;Database=Dekovino;Username=${aws_db_instance.postgres.username};SSL Mode=Require;"
  hangfire_string   = "Host=${aws_db_instance.postgres.address};Port=5432;Database=Dekovino_Hangfire;Username=${aws_db_instance.postgres.username};SSL Mode=Require;"

  # The containers' own network on the server; the API trusts Caddy's X-Forwarded-For from it.
  docker_subnet = "172.28.0.0/16"
}

# ---- Network: public subnets for the server, private ones for the database, no NAT ----

data "aws_availability_zones" "available" {
  state = "available"
}

resource "aws_vpc" "main" {
  cidr_block           = var.vpc_cidr
  enable_dns_support   = true
  enable_dns_hostnames = true
  tags                 = { Name = "${local.name_prefix}-vpc" }
}

resource "aws_internet_gateway" "main" {
  vpc_id = aws_vpc.main.id
  tags   = { Name = "${local.name_prefix}-igw" }
}

resource "aws_subnet" "public" {
  count                   = 2
  vpc_id                  = aws_vpc.main.id
  cidr_block              = cidrsubnet(var.vpc_cidr, 8, count.index)
  availability_zone       = data.aws_availability_zones.available.names[count.index]
  map_public_ip_on_launch = false
  tags                    = { Name = "${local.name_prefix}-public-${count.index}" }
}

# RDS needs subnets in two zones. They have no route to the internet.
resource "aws_subnet" "private" {
  count             = 2
  vpc_id            = aws_vpc.main.id
  cidr_block        = cidrsubnet(var.vpc_cidr, 8, count.index + 10)
  availability_zone = data.aws_availability_zones.available.names[count.index]
  tags              = { Name = "${local.name_prefix}-private-${count.index}" }
}

resource "aws_route_table" "public" {
  vpc_id = aws_vpc.main.id
  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.main.id
  }
  tags = { Name = "${local.name_prefix}-public" }
}

resource "aws_route_table_association" "public" {
  count          = 2
  subnet_id      = aws_subnet.public[count.index].id
  route_table_id = aws_route_table.public.id
}

# The server: HTTP (Let's Encrypt and the redirect) and HTTPS from anywhere, nothing else.
# Shell access is through SSM Session Manager, so there is no SSH port.
resource "aws_security_group" "server" {
  name        = "${local.name_prefix}-server"
  description = "Dekovino server: HTTP and HTTPS in"
  vpc_id      = aws_vpc.main.id

  ingress {
    description = "HTTP (certificate checks, redirect to HTTPS)"
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  ingress {
    description = "HTTPS"
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  egress {
    description = "Outbound (images, AWS APIs, email/SMS providers, the database)"
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

resource "aws_security_group" "database" {
  name        = "${local.name_prefix}-database"
  description = "PostgreSQL from the Dekovino server only"
  vpc_id      = aws_vpc.main.id

  ingress {
    description     = "PostgreSQL from the server"
    from_port       = 5432
    to_port         = 5432
    protocol        = "tcp"
    security_groups = [aws_security_group.server.id]
  }
}

# ---- Database: RDS for PostgreSQL ----

resource "aws_db_subnet_group" "main" {
  name       = "${local.name_prefix}-db-subnets"
  subnet_ids = aws_subnet.private[*].id
}

resource "aws_db_instance" "postgres" {
  identifier     = "${local.name_prefix}-postgres"
  engine         = "postgres"
  engine_version = var.postgres_engine_version
  instance_class = var.db_instance_class
  db_name        = "Dekovino"

  allocated_storage     = var.db_allocated_storage
  max_allocated_storage = var.db_max_allocated_storage
  storage_type          = "gp3"
  storage_encrypted     = true

  # RDS generates the password and keeps it in Secrets Manager; Terraform never sees it.
  username                    = "dekovino_admin"
  manage_master_user_password = true

  db_subnet_group_name   = aws_db_subnet_group.main.name
  vpc_security_group_ids = [aws_security_group.database.id]
  multi_az               = false
  publicly_accessible    = false

  backup_retention_period   = var.db_backup_retention_days
  backup_window             = "20:00-21:00" # 01:30-02:30 IST
  maintenance_window        = "sun:21:30-sun:22:30"
  copy_tags_to_snapshot     = true
  delete_automated_backups  = false
  deletion_protection       = var.deletion_protection
  skip_final_snapshot       = !var.deletion_protection
  final_snapshot_identifier = var.deletion_protection ? "${local.name_prefix}-postgres-final" : null

  auto_minor_version_upgrade      = true
  performance_insights_enabled    = false
  enabled_cloudwatch_logs_exports = ["postgresql"]

  tags = { Name = "${local.name_prefix}-postgres" }
}

# ---- Files: private S3 bucket, CloudFront for the public prefix only ----

resource "aws_s3_bucket" "assets" {
  bucket = "${local.name_prefix}-assets-${data.aws_caller_identity.current.account_id}"
}

resource "aws_s3_bucket_public_access_block" "assets" {
  bucket                  = aws_s3_bucket.assets.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_server_side_encryption_configuration" "assets" {
  bucket = aws_s3_bucket.assets.id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_s3_bucket_versioning" "assets" {
  bucket = aws_s3_bucket.assets.id
  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_lifecycle_configuration" "assets" {
  bucket = aws_s3_bucket.assets.id

  # Uploads not yet attached to a record.
  rule {
    id     = "expire-temp-uploads"
    status = "Enabled"
    filter {
      prefix = "tmp/"
    }
    expiration {
      days = 2
    }
  }

  # Replaced or deleted files stay restorable for 30 days.
  rule {
    id     = "expire-old-versions"
    status = "Enabled"
    filter {}
    noncurrent_version_expiration {
      noncurrent_days = 30
    }
    abort_incomplete_multipart_upload {
      days_after_initiation = 2
    }
  }
}

# Browsers upload straight to S3 with presigned URLs from the site.
resource "aws_s3_bucket_cors_configuration" "assets" {
  bucket = aws_s3_bucket.assets.id
  cors_rule {
    allowed_methods = ["PUT", "GET", "HEAD"]
    allowed_origins = local.origins
    allowed_headers = ["*"]
    expose_headers  = ["ETag"]
    max_age_seconds = 3000
  }
}

resource "aws_cloudfront_origin_access_control" "assets" {
  name                              = "${local.name_prefix}-assets-oac"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

resource "aws_cloudfront_distribution" "assets" {
  enabled     = true
  comment     = "${local.name_prefix} public files"
  price_class = "PriceClass_200" # includes India

  origin {
    domain_name              = aws_s3_bucket.assets.bucket_regional_domain_name
    origin_id                = "s3-assets"
    origin_path              = "/public"
    origin_access_control_id = aws_cloudfront_origin_access_control.assets.id
  }

  default_cache_behavior {
    target_origin_id       = "s3-assets"
    viewer_protocol_policy = "redirect-to-https"
    allowed_methods        = ["GET", "HEAD", "OPTIONS"]
    cached_methods         = ["GET", "HEAD"]
    compress               = true
    # AWS managed "CachingOptimized": keys are unique per upload, so files never change.
    cache_policy_id = "658327ea-f89d-4fab-a63d-7e88639e58f6"
    # AWS managed "SimpleCORS" (Access-Control-Allow-Origin: *): the in-app PDF viewer reads
    # catalogue PDFs with fetch, which needs CORS. Added at the edge so cached copies have it too.
    response_headers_policy_id = "60669652-455b-4ae9-85a4-c4c02393f86c"
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  viewer_certificate {
    cloudfront_default_certificate = true
  }
}

data "aws_iam_policy_document" "assets" {
  statement {
    sid       = "CloudFrontReadsPublicFiles"
    actions   = ["s3:GetObject"]
    resources = ["${aws_s3_bucket.assets.arn}/public/*"]
    principals {
      type        = "Service"
      identifiers = ["cloudfront.amazonaws.com"]
    }
    condition {
      test     = "StringEquals"
      variable = "AWS:SourceArn"
      values   = [aws_cloudfront_distribution.assets.arn]
    }
  }

  statement {
    sid       = "DenyInsecureTransport"
    effect    = "Deny"
    actions   = ["s3:*"]
    resources = [aws_s3_bucket.assets.arn, "${aws_s3_bucket.assets.arn}/*"]
    principals {
      type        = "*"
      identifiers = ["*"]
    }
    condition {
      test     = "Bool"
      variable = "aws:SecureTransport"
      values   = ["false"]
    }
  }
}

resource "aws_s3_bucket_policy" "assets" {
  bucket     = aws_s3_bucket.assets.id
  policy     = data.aws_iam_policy_document.assets.json
  depends_on = [aws_s3_bucket_public_access_block.assets]
}

# ---- Releases: the built web apps and the server's deploy files ----

resource "aws_s3_bucket" "releases" {
  bucket        = "${local.name_prefix}-releases-${data.aws_caller_identity.current.account_id}"
  force_destroy = true
}

resource "aws_s3_bucket_public_access_block" "releases" {
  bucket                  = aws_s3_bucket.releases.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_server_side_encryption_configuration" "releases" {
  bucket = aws_s3_bucket.releases.id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_s3_bucket_lifecycle_configuration" "releases" {
  bucket = aws_s3_bucket.releases.id
  rule {
    id     = "expire-old-site-builds"
    status = "Enabled"
    filter {
      prefix = "site/"
    }
    expiration {
      days = 30
    }
  }
}

# ---- Container images ----

resource "aws_ecr_repository" "app" {
  for_each             = toset(["api", "worker"])
  name                 = "${local.name_prefix}-${each.key}"
  image_tag_mutability = "IMMUTABLE"
  force_delete         = !var.deletion_protection

  image_scanning_configuration {
    scan_on_push = true
  }
}

# Keep the last 10 images of each.
resource "aws_ecr_lifecycle_policy" "app" {
  for_each   = aws_ecr_repository.app
  repository = each.value.name
  policy = jsonencode({
    rules = [{
      rulePriority = 1
      description  = "Keep the last 10 images"
      selection    = { tagStatus = "any", countType = "imageCountMoreThan", countNumber = 10 }
      action       = { type = "expire" }
    }]
  })
}

# ---- Settings and secrets (same module and names as the ECS environments) ----

module "app_config" {
  source = "../../modules/app-config"

  name_prefix = local.name_prefix
  kms_key_arn = null # the AWS-managed key: no monthly key charge
  region      = var.region
  # Redis runs next to the API on the server, inside the private container network.
  redis_connection_string = "redis:6379,abortConnect=false"
  secret_recovery_days    = var.app_environment == "Staging" ? 0 : 30 # staging: gone at once, so a rebuild can reuse the names
  assets_kms_key_arn      = ""
  jwt_issuer              = local.site_url
  settings                = var.app_settings
  tags                    = local.tags
}

locals {
  # Plain settings for both containers (written to app.env on the server).
  app_environment = merge(module.app_config.environment, {
    ASPNETCORE_ENVIRONMENT                  = var.app_environment
    DOTNET_ENVIRONMENT                      = var.app_environment
    ConnectionStrings__Default              = local.connection_string
    ConnectionStrings__HangfireDb           = local.hangfire_string
    Storage__S3__BucketName                 = aws_s3_bucket.assets.bucket
    Storage__S3__ServerSideEncryption       = "AES256"
    Storage__S3__PublicBaseUrl              = "https://${aws_cloudfront_distribution.assets.domain_name}"
    Api__AllowedOrigins__0                  = local.site_url
    Api__ForwardedHeaders__KnownNetworks__0 = local.docker_subnet
    OpenApi__Enabled                        = var.app_environment == "Production" ? "false" : "true"
    Database__AutoInitialize                = "false"
    Backup__Enabled                         = "true"
    Backup__DbInstanceIdentifier            = aws_db_instance.postgres.identifier
  }, local.test_otp_setting, local.sample_data_setting)

  # Staging only: the approved prototype's data (clients, brands, products with their images,
  # e-catalogue PDFs, visualizer rooms, orders, accounts; Database/SampleData/prototype in the API),
  # loaded once into an empty database when the API starts. Deploy with "Reset staging data" to
  # empty the database and files and load it again.
  load_sample_data    = var.app_environment == "Staging" && var.sample_data_password != ""
  sample_data_setting = local.load_sample_data ? { Database__SeedSampleData = "true", SampleData__Set = "prototype" } : {}

  # Staging only: one fixed customer sign-in code, for testing before SMS is set up.
  test_otp_setting = {
    for name, value in { Customers__Otp__FixedCode = var.customer_test_otp } : name => value
    if var.app_environment == "Staging" && value != ""
  }

  # Each secret setting: where the server reads it (secret ARN and JSON key).
  secret_settings = concat(
    [{ name = "Database__Password", secret = aws_db_instance.postgres.master_user_secret[0].secret_arn, key = "password" }],
    [for s in module.app_config.container_secrets : {
      name   = s.name
      secret = regex("^(.*):([^:]+)::$", s.value_from)[0]
      key    = regex("^(.*):([^:]+)::$", s.value_from)[1]
    }],
    [for s in aws_secretsmanager_secret.sample_data : { name = "SampleData__Password", secret = s.arn, key = "Password" }],
  )

  # What the server needs to know about itself (deploy.sh and the Compose file read it).
  server_env = join("\n", [
    "SITE_HOST=${local.site_host}",
    "ACME_EMAIL=${var.acme_email}",
    "REGION=${var.region}",
    "REGISTRY=${data.aws_caller_identity.current.account_id}.dkr.ecr.${var.region}.amazonaws.com",
    "API_REPOSITORY=${aws_ecr_repository.app["api"].name}",
    "WORKER_REPOSITORY=${aws_ecr_repository.app["worker"].name}",
    "RELEASES_BUCKET=${aws_s3_bucket.releases.bucket}",
    "LOG_GROUP_PREFIX=/${local.name_prefix}",
    "DOCKER_SUBNET=${local.docker_subnet}",
  ])
}

# The server's deploy files. deploy.sh reads them on every deploy, so a settings change
# reaches the server with the next deploy (no server rebuild).
resource "aws_s3_object" "deploy" {
  for_each = {
    "deploy/docker-compose.yml" = file("${path.module}/../../../deploy/starter/docker-compose.yml")
    "deploy/Caddyfile"          = file("${path.module}/../../../deploy/starter/Caddyfile")
    "deploy/deploy.sh"          = file("${path.module}/../../../deploy/starter/deploy.sh")
    "deploy/refresh-secrets.sh" = file("${path.module}/../../../deploy/starter/refresh-secrets.sh")
    "deploy/app.env"            = join("\n", [for k, v in local.app_environment : "${k}=${v}"])
    "deploy/secrets.json"       = jsonencode(local.secret_settings)
    "deploy/server.env"         = local.server_env
  }
  bucket  = aws_s3_bucket.releases.id
  key     = each.key
  content = each.value
}

# ---- The server ----

data "aws_ssm_parameter" "al2023" {
  name = "/aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-x86_64"
}

data "aws_iam_policy_document" "server_assume" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["ec2.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "server" {
  name               = "${local.name_prefix}-server"
  assume_role_policy = data.aws_iam_policy_document.server_assume.json
}

# Session Manager (shell and the deploy commands) instead of SSH.
resource "aws_iam_role_policy_attachment" "server_ssm" {
  role       = aws_iam_role.server.name
  policy_arn = "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"
}

data "aws_iam_policy_document" "server" {
  statement {
    sid       = "AppFiles"
    actions   = ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"]
    resources = ["${aws_s3_bucket.assets.arn}/*"]
  }
  statement {
    sid       = "AppFilesList"
    actions   = ["s3:ListBucket"]
    resources = [aws_s3_bucket.assets.arn]
  }
  statement {
    sid       = "Releases"
    actions   = ["s3:GetObject", "s3:ListBucket"]
    resources = [aws_s3_bucket.releases.arn, "${aws_s3_bucket.releases.arn}/*"]
  }
  statement {
    sid       = "Secrets"
    actions   = ["secretsmanager:GetSecretValue"]
    resources = distinct([for s in local.secret_settings : s.secret])
  }
  statement {
    sid       = "PullImages"
    actions   = ["ecr:BatchCheckLayerAvailability", "ecr:GetDownloadUrlForLayer", "ecr:BatchGetImage"]
    resources = [for r in aws_ecr_repository.app : r.arn]
  }
  statement {
    sid       = "RegistrySignIn"
    actions   = ["ecr:GetAuthorizationToken"]
    resources = ["*"] # does not support resource-level permissions
  }
  statement {
    sid       = "Logs"
    actions   = ["logs:CreateLogStream", "logs:PutLogEvents", "logs:DescribeLogStreams"]
    resources = [for g in aws_cloudwatch_log_group.app : "${g.arn}:*"]
  }
  statement {
    sid       = "BackupCheck"
    actions   = ["rds:DescribeDBSnapshots", "rds:DescribeDBInstances"]
    resources = ["*"] # Describe actions do not support resource-level scoping
  }
}

resource "aws_iam_role_policy" "server" {
  name   = "${local.name_prefix}-server"
  role   = aws_iam_role.server.id
  policy = data.aws_iam_policy_document.server.json
}

# A new profile gets a new name and is attached before the old one goes: EC2 links a
# server to a profile's id, so a profile re-created under the same name would leave the
# server without permissions.
resource "aws_iam_instance_profile" "server" {
  name_prefix = "${local.name_prefix}-server-"
  role        = aws_iam_role.server.name

  lifecycle {
    create_before_destroy = true
  }
}

resource "aws_cloudwatch_log_group" "app" {
  for_each          = toset(["api", "worker", "web"])
  name              = "/${local.name_prefix}/${each.key}"
  retention_in_days = var.log_retention_days
}

resource "aws_instance" "server" {
  ami                    = data.aws_ssm_parameter.al2023.insecure_value
  instance_type          = var.server_instance_type
  subnet_id              = aws_subnet.public[0].id
  vpc_security_group_ids = [aws_security_group.server.id]
  iam_instance_profile   = aws_iam_instance_profile.server.name
  user_data              = file("${path.module}/../../../deploy/starter/cloud-init.sh")
  monitoring             = false

  # Internet from the first boot (cloud-init installs Docker); the fixed IP replaces it.
  associate_public_ip_address = true

  # IMDSv2 only; 2 hops so the containers can use the server's role.
  metadata_options {
    http_endpoint               = "enabled"
    http_tokens                 = "required"
    http_put_response_hop_limit = 2
  }

  root_block_device {
    volume_type           = "gp3"
    volume_size           = var.server_disk_gb
    encrypted             = true
    delete_on_termination = true
  }

  # A new Amazon Linux image must not replace a running server; patch it in place.
  lifecycle {
    ignore_changes = [ami, user_data]
  }

  tags = { Name = "${local.name_prefix}-server" }
}

resource "aws_eip" "server" {
  domain = "vpc"
  tags   = { Name = "${local.name_prefix}-server" }
}

resource "aws_eip_association" "server" {
  instance_id   = aws_instance.server.id
  allocation_id = aws_eip.server.id
}

# ---- Domain (optional): <domain> and www.<domain> point at the server ----

resource "aws_route53_record" "site" {
  for_each = var.hosted_zone_id != "" && var.domain_name != "" ? toset([var.domain_name, "www.${var.domain_name}"]) : toset([])
  zone_id  = var.hosted_zone_id
  name     = each.key
  type     = "A"
  ttl      = 300
  records  = [aws_eip.server.public_ip]
}

# ---- Alarms: email when the server, the site or the database is in trouble ----

resource "aws_sns_topic" "alerts" {
  name = "${local.name_prefix}-alerts"
}

resource "aws_sns_topic_subscription" "alerts" {
  for_each  = toset(var.alert_emails)
  topic_arn = aws_sns_topic.alerts.arn
  protocol  = "email"
  endpoint  = each.key
}

# A failed hardware check recovers the server onto healthy hardware (same IP and disk).
resource "aws_cloudwatch_metric_alarm" "server_recover" {
  alarm_name          = "${local.name_prefix}-server-recover"
  alarm_description   = "The server failed its system status check; AWS moves it to healthy hardware."
  namespace           = "AWS/EC2"
  metric_name         = "StatusCheckFailed_System"
  dimensions          = { InstanceId = aws_instance.server.id }
  statistic           = "Maximum"
  period              = 60
  evaluation_periods  = 2
  threshold           = 1
  comparison_operator = "GreaterThanOrEqualToThreshold"
  alarm_actions       = ["arn:aws:automate:${var.region}:ec2:recover", aws_sns_topic.alerts.arn]
}

resource "aws_cloudwatch_metric_alarm" "server_unhealthy" {
  alarm_name          = "${local.name_prefix}-server-unhealthy"
  alarm_description   = "The server failed its status check (the operating system is not responding)."
  namespace           = "AWS/EC2"
  metric_name         = "StatusCheckFailed_Instance"
  dimensions          = { InstanceId = aws_instance.server.id }
  statistic           = "Maximum"
  period              = 60
  evaluation_periods  = 3
  threshold           = 1
  comparison_operator = "GreaterThanOrEqualToThreshold"
  alarm_actions       = ["arn:aws:automate:${var.region}:ec2:reboot", aws_sns_topic.alerts.arn]
}

resource "aws_cloudwatch_metric_alarm" "server_cpu" {
  alarm_name          = "${local.name_prefix}-server-cpu"
  alarm_description   = "The server is busy (CPU over 80% for 15 minutes): time for a bigger server or the ECS setup."
  namespace           = "AWS/EC2"
  metric_name         = "CPUUtilization"
  dimensions          = { InstanceId = aws_instance.server.id }
  statistic           = "Average"
  period              = 300
  evaluation_periods  = 3
  threshold           = 80
  comparison_operator = "GreaterThanThreshold"
  alarm_actions       = [aws_sns_topic.alerts.arn]
  ok_actions          = [aws_sns_topic.alerts.arn]
}

resource "aws_cloudwatch_metric_alarm" "db_cpu" {
  alarm_name          = "${local.name_prefix}-db-cpu"
  alarm_description   = "The database is busy (CPU over 80% for 15 minutes)."
  namespace           = "AWS/RDS"
  metric_name         = "CPUUtilization"
  dimensions          = { DBInstanceIdentifier = aws_db_instance.postgres.identifier }
  statistic           = "Average"
  period              = 300
  evaluation_periods  = 3
  threshold           = 80
  comparison_operator = "GreaterThanThreshold"
  alarm_actions       = [aws_sns_topic.alerts.arn]
  ok_actions          = [aws_sns_topic.alerts.arn]
}

resource "aws_cloudwatch_metric_alarm" "db_storage" {
  alarm_name          = "${local.name_prefix}-db-storage"
  alarm_description   = "The database has less than 2 GB free (storage grows by itself up to the limit)."
  namespace           = "AWS/RDS"
  metric_name         = "FreeStorageSpace"
  dimensions          = { DBInstanceIdentifier = aws_db_instance.postgres.identifier }
  statistic           = "Minimum"
  period              = 300
  evaluation_periods  = 1
  threshold           = 2147483648
  comparison_operator = "LessThanThreshold"
  alarm_actions       = [aws_sns_topic.alerts.arn]
}

# ---- Staging sample data: the password of every sample account ----
resource "aws_secretsmanager_secret" "sample_data" {
  count       = local.load_sample_data ? 1 : 0
  name        = "${local.name_prefix}/sample-data"
  description = "Password of the staging sample accounts (clients, dealers, staff, designer)."
  # Staging only: gone at once when removed, so the name can be used again.
  recovery_window_in_days = 0
  tags                    = local.tags
}

resource "aws_secretsmanager_secret_version" "sample_data" {
  count         = local.load_sample_data ? 1 : 0
  secret_id     = aws_secretsmanager_secret.sample_data[0].id
  secret_string = jsonencode({ Password = var.sample_data_password })
}
