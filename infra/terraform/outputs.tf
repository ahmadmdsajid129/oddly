output "ecs_cluster_name" {
  value = aws_ecs_cluster.main.name
}

output "postgres_endpoint" {
  value     = aws_db_instance.postgres.endpoint
  sensitive = true
}

output "redis_primary_endpoint" {
  value     = aws_elasticache_replication_group.redis.primary_endpoint_address
  sensitive = true
}

output "share_cards_bucket" {
  value = cloudflare_r2_bucket.share_cards.name
}

