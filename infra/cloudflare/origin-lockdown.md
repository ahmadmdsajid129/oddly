# Cloudflare Origin IP Lockdown & WAF Runbook (P12.11)

## Origin Lockdown Rules

1. **Authenticated Origin Pulls (mTLS):** Enable Cloudflare Authenticated Origin Pulls so the origin TLS proxy rejects any handshake without Cloudflare's client certificate.
2. **Firewall / Security Group Allowlist:** Allow inbound TCP `443` **only** from official Cloudflare IPv4/IPv6 ranges (`https://www.cloudflare.com/ips-v4` and `https://www.cloudflare.com/ips-v6`). Deny all other public ingress to API (`4000`) and Web (`3000`).
3. **Admin Surface Isolation:** Restrict `admin.oddly.game` via Cloudflare Access (Zero Trust) + TOTP 2FA + admin email allowlist (`apps/admin/src/lib/auth.ts`).
4. **WAF Ruleset:** Apply `infra/cloudflare/waf-rules.json` for `/v1/answers`, `/v1/auth/*`, and Bot Management score `< 30` challenges.

