# Oddly Mission Control — Perf Report (Stage A3)

| Endpoint | Samples | p50 (ms) | p95 (ms) | p99 (ms) | Payload Bytes | Notes |
|---|---|---|---|---|---|---|
| `GET /v1/admin/overview` | 0 | N/A (API offline) | N/A | N/A | 0 | Single-row `admin_overview_snapshot` PK lookup / `adm:v1:overview` Redis |
