# Operations, Content Governance, Backup & Emergency Rollback Runbook

**System:** The TOEFL House Public Edge (`https://toeflhouse.com`) & Internal CMS (`LEGACY_CMS`)
**Last Updated:** 2026-11-30

---

## 1. Pre-Deployment Build & Quality Gate

Every change to `cloudflare/site-v2/` or `cloudflare/pages-edge/` must pass all four local checks before deployment:

```bash
# 1. Compile dist/_worker.js (bundles & minifies site.css + editorial.css, gzip-packs JSON copy)
node cloudflare/site-v2/build.mjs

# 2. Enforce strict CI byte budgets
test $(wc -c < cloudflare/pages-edge/worker.mjs) -lt 25000
test $(wc -c < cloudflare/site-v2/dist/_worker.js) -lt 400000
test $(wc -c < cloudflare/site-v2/site.css) -lt 75000
test $(wc -c < cloudflare/site-v2/site.js) -lt 10000

# 3. Run all offline unit, security, localization & ERP boundary suites (149 tests)
node --test cloudflare/site-v2/tests/*.test.mjs cloudflare/pages-edge/tests/*.test.mjs cloudflare/analytics/tests/*.test.mjs
```

---

## 2. Content Governance Rules for Editors

When updating published schedules, statistics, or course summaries in `/admin` (`cloudflare/internal/cms-worker.js`) or in authored source files:

1. **Afghan Dari (`fa-AF`) Terminology:**
   - Always use `دانشگاه` / `دانشگاهی` in Dari (`fa`) copy. Never use `پوهنتون` in Dari (`v2DariEditorial` normalizes it automatically at render time, while Pashto `/ps/` preserves `پوهنتون`).
   - Always use the current institutional name `تافل هوس` (never `خانه موفقیت`).
   - Use standard `روبه‌روی مرکز جلیلی` spelling.
2. **Online Platform Accuracy:**
   - All 1-to-1 live online instruction uses **Google Meet** (never advertise `Zoom`, even though the historical URL slug `/courses/online-individual-zoom/` is preserved for SEO link equity).
3. **Tuition & Outcome Honesty:**
   - Only publish verified AFN amounts (`General English`: AFN 500/month; `EAP`: AFN 1,000/month / AFN 2,000 per level; `Special Speaking`: AFN 2,000 full 2-month semester). Where fees vary by intake or 1-to-1 arrangement, state *"Confirm with admissions"*.
   - Never claim guaranteed TOEFL scores, scholarships, visas, or university admission.
4. **Approved Visual Palette:**
   - `site.css` and `editorial.css` strictly enforce the 23 approved Red/White/Neutral hex values (`landing.test.mjs` blocks unapproved colors automatically).

---

## 3. D1 Public CMS Backup & Restore Procedure

Although `cloudflare/site-v2/` has a complete built-in `v2FallbackCms()` catalog (ensuring `https://toeflhouse.com` stays 100% online with HTTP `200` even if D1 is unreachable), take a timestamped D1 backup before major CMS schema or content migrations:

```bash
# Export public D1 database snapshot (requires authorized Wrangler session)
npx wrangler d1 export toefl-house-cms --remote --output="backups/cms-$(date -u +%Y%m%dT%H%M%SZ).sql"

# Verify read-only public JSON snapshot without touching private admin tables
curl -fsS https://toeflhouse.com/api/content | jq '{revision, psRevision, programs: (.main.locales.en.programs | length)}'
```

*(Never commit raw D1 SQL dumps containing `admin_users` or `admin_sessions` tables to Git.)*

---

## 4. Instant Emergency Rollback Procedure

### Scenario A: Public Website (`toeflhouse.com`) Regression
1. **Cloudflare Dashboard Instant Rollback (< 60 seconds):**
   - Open **Cloudflare Dashboard -> Workers & Pages -> `toeflhouse` -> Deployments**.
   - Locate the previous known-good production deployment and click **Rollback to this deployment**.
2. **Git Revert & Re-verify:**
   - Revert the offending commit on `main`, run `node cloudflare/site-v2/build.mjs`, and verify `production-full-acceptance.mjs` across all 81 routes.

### Scenario B: `LEGACY_CMS` Service Degradation
- **Automatic Graceful Degradation:** `v2Cms(env)` automatically catches D1/CMS errors and serves `v2FallbackCms()` across all 81 English, Dari, and Pashto pages with zero downtime. `/admin` fails closed with `503 Service Unavailable` (`Cache-Control: no-store`).

---

## 5. Monthly Institutional Health Checklist

- [ ] Confirm GitHub Actions scheduled nightly workflow (`toefl-v2-production-quality.yml`, `03:17 UTC`) is green across all 81 canonical routes and axe-core WCAG 2.2 AA checks.
- [ ] Run `node cloudflare/site-v2/lighthouse-baseline.mjs` against `https://toeflhouse.com` (`/` `/fa/` `/ps/` `/admissions/` `/courses/toefl-preparation/` `/guides/toefl-ibt-2026/`) and confirm Performance >= 90, Accessibility >= 95, Best Practices >= 95, SEO >= 95, and CLS <= 0.05.
- [ ] Verify WhatsApp destination `+93 794 357 509` and reception phone `+93 745 651 844` with campus reception before each new semester campaign.
