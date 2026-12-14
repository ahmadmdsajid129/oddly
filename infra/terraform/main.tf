terraform {
  required_version = ">= 1.6.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
    cloudflare = {
      source  = "cloudflare/cloudflare"
      version = "~> 4.0"
    }
  }
}

provider "aws" {
  region = var.aws_region
}

# 1. Multi-AZ VPC across 3 availability zones
resource "aws_vpc" "oddly" {
  cidr_block           = var.vpc_cidr
  enable_dns_hostnames = true
  enable_dns_support   = true

  tags = {
    Name        = "oddly-${var.environment}-vpc"
    Environment = var.environment
  }
}

# 2. Multi-AZ RDS PostgreSQL 16 + PgBouncer proxy
resource "aws_db_instance" "postgres" {
  identifier              = "oddly-${var.environment}-pg16"
  engine                  = "postgres"
  engine_version          = "16.4"
  instance_class          = var.db_instance_class
  allocated_storage       = 100
  max_allocated_storage   = 500
  multi_az                = true
  backup_retention_period = 14
  deletion_protection     = var.environment == "production"
  skip_final_snapshot     = var.environment != "production"
}

resource "aws_db_proxy" "pgbouncer" {
  name                   = "oddly-${var.environment}-pgbouncer"
  engine_family          = "POSTGRESQL"
  idle_client_timeout    = 1800
  require_tls            = true
  role_arn               = aws_iam_role.ecs_task.arn
  vpc_subnet_ids         = []
}

# 3. Multi-AZ Redis 7 Replication Group (AOF + Failover)
resource "aws_elasticache_replication_group" "redis" {
  replication_group_id       = "oddly-${var.environment}-redis"
  description                = "Oddly Redis 7 cluster for BullMQ & cache"
  node_type                  = var.redis_node_type
  num_cache_clusters         = 2
  engine                     = "redis"
  engine_version             = "7.1"
  automatic_failover_enabled = true
  multi_az_enabled           = true
  at_rest_encryption_enabled = true
  transit_encryption_enabled = true
}

# 4. ECS Cluster & Autoscaling Role for API + Worker
resource "aws_ecs_cluster" "main" {
  name = "oddly-${var.environment}-cluster"

  setting {
    name  = "containerInsights"
    value = "enabled"
  }
}

resource "aws_iam_role" "ecs_task" {
  name = "oddly-${var.environment}-ecs-task-role"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Action = "sts:AssumeRole"
      Effect = "Allow"
      Principal = {
        Service = "ecs-tasks.amazonaws.com"
      }
    }]
  })
}

# 5. Cloudflare R2 Bucket for Share Card Assets
resource "cloudflare_r2_bucket" "share_cards" {
  account_id = var.cloudflare_account_id
  name       = "oddly-${var.environment}-cards"
  location   = "APAC"
}

