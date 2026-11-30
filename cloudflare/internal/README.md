# Archived Internal CMS Worker (`toeflhouse-cms-internal`)

This directory preserves the audited source of the internal Cloudflare Worker (`toeflhouse-cms-internal`) bound via `LEGACY_CMS` in `cloudflare/pages-edge/worker.mjs` (resolving repository governance Issue #25).

## Scope and Security Boundary

- **Public V2 Website (`cloudflare/site-v2/` + `cloudflare/pages-edge/worker.mjs`)**: Serves all 81 canonical public routes (`https://toeflhouse.com/`), `/api/content` (strictly allowlisted read-only projection), sitemaps, `robots.txt`, `llms.txt`, and pinned static assets.
- **Internal CMS Worker (`cloudflare/internal/cms-worker.js`)**: Handles `/admin/*` and `/api/admin/*` authenticated editorial routes, plus legacy `/assets/aistudio/*` and `/media/*` binary asset fallback.
- **Zero Embedded Secrets**: Authentication uses D1 (`CMS_DB`) `staff_users` records with PBKDF2-SHA256 password hashing, per-user TOTP (`HMAC-SHA1`) verification, and revocable hashed session tokens (`HttpOnly; Secure; SameSite=Strict`). No passwords, session tokens, TOTP secrets, or API keys are stored in source control.
- **Strict Isolation**: All `/admin/*` and `/api/admin/*` responses enforce `Cache-Control: private, no-store` and `X-Robots-Tag: noindex, nofollow, noarchive`. Public website visitors never receive staff or session tables.
