variable "environment" {
  type        = string
  description = "Deployment environment (staging or production)"
  default     = "production"
}

variable "aws_region" {
  type        = string
  description = "Primary AWS region (Mumbai ap-south-1 for IST latency)"
  default     = "ap-south-1"
}

variable "vpc_cidr" {
  type        = string
  default     = "10.20.0.0/16"
}

variable "api_min_capacity" {
  type        = number
  default     = 2
}

variable "api_max_capacity" {
  type        = number
  default     = 12
}

variable "db_instance_class" {
  type        = string
  default     = "db.r6g.large"
}

variable "redis_node_type" {
  type        = string
  default     = "cache.r6g.large"
}

variable "cloudflare_account_id" {
  type        = string
  description = "Cloudflare Account ID for R2 share cards bucket"
}

