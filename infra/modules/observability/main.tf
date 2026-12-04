#
# Observability module: an SNS alert topic plus CloudWatch alarms for the signals
# §12 requires (ALB 5xx/latency, ECS task health, RDS CPU/storage, Redis), and a
# dashboard. Alarms notify the SNS topic; subscribe email/PagerDuty out-of-band.
#

terraform {
  required_version = ">= 1.9.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.70"
    }
  }
}

data "aws_region" "current" {}

# ---- Alert topic ----
resource "aws_sns_topic" "alerts" {
  name              = "${var.name_prefix}-alerts"
  kms_master_key_id = var.kms_key_arn
  tags              = var.tags
}

resource "aws_sns_topic_subscription" "email" {
  for_each  = toset(var.alert_emails)
  topic_arn = aws_sns_topic.alerts.arn
  protocol  = "email"
  endpoint  = each.value
}

# ---- ALB alarms ----
resource "aws_cloudwatch_metric_alarm" "alb_5xx" {
  alarm_name          = "${var.name_prefix}-alb-5xx"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = 2
  period              = 60
  threshold           = var.alb_5xx_threshold
  statistic           = "Sum"
  namespace           = "AWS/ApplicationELB"
  metric_name         = "HTTPCode_Target_5XX_Count"
  dimensions          = { LoadBalancer = var.alb_arn_suffix }
  alarm_description   = "Target 5xx responses exceed threshold."
  alarm_actions       = [aws_sns_topic.alerts.arn]
  ok_actions          = [aws_sns_topic.alerts.arn]
  treat_missing_data  = "notBreaching"
  tags                = var.tags
}

resource "aws_cloudwatch_metric_alarm" "alb_latency" {
  alarm_name          = "${var.name_prefix}-alb-latency-p99"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = 3
  period              = 60
  threshold           = var.alb_latency_threshold_seconds
  extended_statistic  = "p99"
  namespace           = "AWS/ApplicationELB"
  metric_name         = "TargetResponseTime"
  dimensions          = { LoadBalancer = var.alb_arn_suffix }
  alarm_description   = "p99 target latency exceeds threshold."
  alarm_actions       = [aws_sns_topic.alerts.arn]
  treat_missing_data  = "notBreaching"
  tags                = var.tags
}

# ---- ECS service health (running task count) ----
resource "aws_cloudwatch_metric_alarm" "ecs_api_tasks" {
  alarm_name          = "${var.name_prefix}-ecs-api-running-low"
  comparison_operator = "LessThanThreshold"
  evaluation_periods  = 2
  period              = 60
  threshold           = var.api_min_running_tasks
  statistic           = "Average"
  namespace           = "ECS/ContainerInsights"
  metric_name         = "RunningTaskCount"
  dimensions          = { ClusterName = var.ecs_cluster_name, ServiceName = var.api_service_name }
  alarm_description   = "API running task count below minimum."
  alarm_actions       = [aws_sns_topic.alerts.arn]
  treat_missing_data  = "breaching"
  tags                = var.tags
}

# ---- RDS alarms ----
resource "aws_cloudwatch_metric_alarm" "rds_cpu" {
  alarm_name          = "${var.name_prefix}-rds-cpu-high"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = 3
  period              = 300
  threshold           = var.rds_cpu_threshold
  statistic           = "Average"
  namespace           = "AWS/RDS"
  metric_name         = "CPUUtilization"
  dimensions          = { DBInstanceIdentifier = var.rds_instance_id }
  alarm_description   = "RDS CPU utilization sustained high."
  alarm_actions       = [aws_sns_topic.alerts.arn]
  tags                = var.tags
}

resource "aws_cloudwatch_metric_alarm" "rds_storage" {
  alarm_name          = "${var.name_prefix}-rds-free-storage-low"
  comparison_operator = "LessThanThreshold"
  evaluation_periods  = 1
  period              = 300
  threshold           = var.rds_free_storage_bytes_threshold
  statistic           = "Average"
  namespace           = "AWS/RDS"
  metric_name         = "FreeStorageSpace"
  dimensions          = { DBInstanceIdentifier = var.rds_instance_id }
  alarm_description   = "RDS free storage below threshold."
  alarm_actions       = [aws_sns_topic.alerts.arn]
  tags                = var.tags
}

# ---- ElastiCache alarm ----
resource "aws_cloudwatch_metric_alarm" "redis_cpu" {
  alarm_name          = "${var.name_prefix}-redis-cpu-high"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = 3
  period              = 300
  threshold           = var.redis_cpu_threshold
  statistic           = "Average"
  namespace           = "AWS/ElastiCache"
  metric_name         = "EngineCPUUtilization"
  dimensions          = { ReplicationGroupId = var.redis_replication_group_id }
  alarm_description   = "Redis engine CPU sustained high."
  alarm_actions       = [aws_sns_topic.alerts.arn]
  treat_missing_data  = "notBreaching"
  tags                = var.tags
}

# ---- Application log events ----
# The apps write JSON logs (Logging:Console:FormatterName = json); security and
# operational events carry fixed EventIds, defined in SecurityEvents.cs (1xxx)
# and WorkerEvents.cs (2xxx). Each entry becomes a metric filter plus an alarm.
locals {
  log_event_namespace = "${var.name_prefix}/LogEvents"

  log_event_alarms = {
    "refresh-token-reuse" = {
      log_group   = var.api_log_group_name
      pattern     = "{ $.EventId = 1004 }"
      threshold   = 0
      description = "A revoked refresh token was replayed: a session token may be stolen. The session was revoked."
    }
    "sign-in-failures" = {
      log_group   = var.api_log_group_name
      pattern     = "{ $.EventId = 1002 }"
      threshold   = var.sign_in_failure_threshold
      description = "Unusual number of failed sign-ins (possible credential stuffing)."
    }
    "account-lockouts" = {
      log_group   = var.api_log_group_name
      pattern     = "{ $.EventId = 1003 }"
      threshold   = var.account_lockout_threshold
      description = "Unusual number of accounts locked out after failed sign-ins."
    }
    "backup-verification-failed" = {
      log_group   = var.worker_log_group_name
      pattern     = "{ $.EventId = 2001 }"
      threshold   = 0
      description = "The worker could not verify a recent, restorable RDS backup."
    }
    "failed-jobs" = {
      log_group   = var.worker_log_group_name
      pattern     = "{ $.EventId = 2002 }"
      threshold   = 0
      description = "Failed background jobs exceed the worker's threshold."
    }
    "api-errors" = {
      log_group   = var.api_log_group_name
      pattern     = "{ $.LogLevel = \"Error\" || $.LogLevel = \"Critical\" }"
      threshold   = var.app_error_threshold
      description = "The API logged an unusual number of errors."
    }
    "worker-errors" = {
      log_group   = var.worker_log_group_name
      pattern     = "{ $.LogLevel = \"Error\" || $.LogLevel = \"Critical\" }"
      threshold   = var.app_error_threshold
      description = "The worker logged an unusual number of errors."
    }
  }
}

resource "aws_cloudwatch_log_metric_filter" "log_event" {
  for_each       = local.log_event_alarms
  name           = "${var.name_prefix}-${each.key}"
  log_group_name = each.value.log_group
  pattern        = each.value.pattern

  metric_transformation {
    name          = each.key
    namespace     = local.log_event_namespace
    value         = "1"
    default_value = "0"
  }
}

resource "aws_cloudwatch_metric_alarm" "log_event" {
  for_each            = local.log_event_alarms
  alarm_name          = "${var.name_prefix}-${each.key}"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = 1
  period              = var.log_event_alarm_period_seconds
  threshold           = each.value.threshold
  statistic           = "Sum"
  namespace           = local.log_event_namespace
  metric_name         = aws_cloudwatch_log_metric_filter.log_event[each.key].metric_transformation[0].name
  alarm_description   = each.value.description
  alarm_actions       = [aws_sns_topic.alerts.arn]
  ok_actions          = [aws_sns_topic.alerts.arn]
  treat_missing_data  = "notBreaching"
  tags                = var.tags
}

# ---- Dashboard ----
resource "aws_cloudwatch_dashboard" "main" {
  dashboard_name = "${var.name_prefix}-overview"
  dashboard_body = jsonencode({
    widgets = [
      {
        type = "metric"
        x    = 0, y = 0, width = 12, height = 6
        properties = {
          title  = "ALB requests & 5xx"
          region = data.aws_region.current.name
          metrics = [
            ["AWS/ApplicationELB", "RequestCount", "LoadBalancer", var.alb_arn_suffix],
            ["AWS/ApplicationELB", "HTTPCode_Target_5XX_Count", "LoadBalancer", var.alb_arn_suffix]
          ]
          view   = "timeSeries"
          period = 60
        }
      },
      {
        type = "metric"
        x    = 12, y = 0, width = 12, height = 6
        properties = {
          title  = "ALB latency (p50/p99)"
          region = data.aws_region.current.name
          metrics = [
            ["AWS/ApplicationELB", "TargetResponseTime", "LoadBalancer", var.alb_arn_suffix, { stat = "p50" }],
            ["AWS/ApplicationELB", "TargetResponseTime", "LoadBalancer", var.alb_arn_suffix, { stat = "p99" }]
          ]
          view   = "timeSeries"
          period = 60
        }
      },
      {
        type = "metric"
        x    = 0, y = 6, width = 12, height = 6
        properties = {
          title  = "RDS CPU & free storage"
          region = data.aws_region.current.name
          metrics = [
            ["AWS/RDS", "CPUUtilization", "DBInstanceIdentifier", var.rds_instance_id],
            ["AWS/RDS", "FreeStorageSpace", "DBInstanceIdentifier", var.rds_instance_id, { yAxis = "right" }]
          ]
          view   = "timeSeries"
          period = 300
        }
      },
      {
        type = "metric"
        x    = 12, y = 6, width = 12, height = 6
        properties = {
          title  = "Redis engine CPU"
          region = data.aws_region.current.name
          metrics = [
            ["AWS/ElastiCache", "EngineCPUUtilization", "ReplicationGroupId", var.redis_replication_group_id]
          ]
          view   = "timeSeries"
          period = 300
        }
      }
    ]
  })
}
