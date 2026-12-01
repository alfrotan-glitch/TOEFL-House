# Public Website Operations, Preview Gate & Rollback Runbook

**System:** Project A — The TOEFL House Public Website (`https://toeflhouse.com/`)
**Repository:** `alfrotan-glitch/TOEFL-House` (`cloudflare/pages-edge/`, `cloudflare/site-v2/`, `cloudflare/analytics/`)
**ERP Boundary:** Project B (Frappe Framework / ERPNext) is an independent external system; this runbook governs **only** the Cloudflare public website.

---

> **Release hold:** The legacy direct-upload script is deliberately blocked before staging or deployment. Its downloaded bytes were not independently checked against the historical provider IDs, and shared preview bindings have not been proven isolated. Do not remove the stop or publish a preview/production bundle until the migration, privacy and isolation evidence in `docs/RELEASE_HOLD_AND_PREVIEW.md` is independently reviewed. The local preview is synthetic and cannot qualify a release.

## 1. Pre-Publication Mandatory Release Gate

Before any Cloudflare Pages production deployment to `https://toeflhouse.com/`:

1. **Compile & Check Budgets:**
   ```bash
   node cloudflare/site-v2/build.mjs
   test $(wc -c < cloudflare/pages-edge/worker.mjs) -lt 25000
   test $(wc -c < cloudflare/site-v2/dist/_worker.js) -lt 400000
   test $(wc -c < cloudflare/site-v2/site.css) -lt 75000
   test $(wc -c < cloudflare/site-v2/site.js) -lt 10000
   ```
2. **Run Complete Unit & Edge Security Suites (`146` offline tests):**
   ```bash
   node --test cloudflare/site-v2/tests/admissions-whatsapp-destination.test.mjs \
     cloudflare/site-v2/tests/campus-assets.test.mjs \
     cloudflare/site-v2/tests/campus-service.test.mjs \
     cloudflare/site-v2/tests/eap-editorial.test.mjs \
     cloudflare/site-v2/tests/landing.test.mjs \
     cloudflare/site-v2/tests/mobile-menu-focus.test.mjs \
     cloudflare/site-v2/tests/online-admissions-format.test.mjs \
     cloudflare/site-v2/tests/textbook-library.test.mjs \
     cloudflare/site-v2/tests/world-class-transformation.test.mjs
   node --test cloudflare/pages-edge/tests/*.test.mjs
   node --test cloudflare/analytics/tests/*.test.mjs
   ```
   - Verifies all **81** canonical sitemap routes (`27` per language across `en`, `fa-AF`, `ps-AF`).
   - Verifies all **324** exact alias `301` redirects (`81` routes × `2` legacy/www hosts × `GET`/`HEAD`) with query preservation and private-route non-redirect isolation.
   - Verifies `CMS_DB`, `CAMPUS_ASSETS`, `ASSETS`, `LEGACY_CMS`, and Cloudflare Web Analytics bindings.
3. **Validate on Isolated Preview (`preview-server.mjs` + GitHub Actions `isolated-preview-release-gate`):**
   ```bash
   PORT=8788 node cloudflare/site-v2/preview-server.mjs
   ```
   - These historical checks use synthetic fixtures and cannot qualify production. Browser and Lighthouse suites require independently verified network isolation before they are re-enabled in the release gate. Confirm `production-full-acceptance.mjs` (all 81 routes `200 OK`, `X-Robots-Tag: noindex, nofollow, noarchive` on preview), `final-production-navigation.mjs`, `general-english-live-acceptance.mjs`, `accessibility-audit.cjs` (WCAG A/AA), `dari-typography-browser.cjs` (`THDari` OFL font + zero `پوهنتون` in Dari), `world-class-browser-qa.cjs`, and `isolated-preview-lighthouse.mjs` (Lighthouse 13.6.0 mobile audit).

---

## 2. Preserved Production Bindings & Known Open Operational Issues

- **Preserved Bindings (Never Rename or Remove):**
  - `CMS_DB` — Cloudflare D1 database holding published trilingual content (`content` rev 40, `pashto_content` rev 21). Public site performs strictly `SELECT` read-only queries.
  - `CAMPUS_ASSETS` / `ASSETS` — Serves verified `/assets/campus/toefl-campus-{640,1536}.webp` and immutable `/assets/aistudio/*` files.
  - `LEGACY_CMS` — Service/origin binding for protected `/admin/*` and `/api/admin/*` routes.
- **Open Operational Issues Kept Transparent:**
  - **Issue `#25` (`Restore legacy CMS/auth dependency health`):** Two pre-V2 archival `.pages.dev` deployments (`68381d7a` and `0c14f299`) return HTTP 503 on historical `/api/content`, while canonical `https://toeflhouse.com/api/content` is healthy (`200 OK`, `cmsStatus: "connected"`). Do **not** run unapproved write/publish mutations against production D1, and do **not** close Issue `#25` until owner-authorized test-account publish/rollback verification is completed.
  - **Issue `#94` (`Reconcile public directory contact information`):** External third-party profiles (`schoolandcollegelistings.com`, `bizlaza.com`) require owner-authorized external edits and public readback before closing.
  - **Retired Preview Hosts Returning HTTP 404:** `admissions-copy-cleanup-2026.toeflhouse.pages.dev` (referenced in `.github/workflows/toeflhouse-fullname-alias.yml`) and `thaf.pages.dev` are retired deployments returning HTTP 404. Do not modify `cloudflare/short-alias/*` without first updating or retiring those legacy preview targets with owner approval.

---

## 3. Instant Rollback Procedure

1. **Cloudflare Pages Instant Rollback (< 60 seconds):**
   - In Cloudflare Dashboard → **Workers & Pages** → `toeflhouse` → **Deployments**, select the previous verified production deployment (`95d607d` or prior green deployment) and click **Rollback to this deployment**.
   - Because public website releases perform **zero** D1 schema or data mutations, Worker rollback is instantaneous and stateless.
2. **Git Revert:**
   - Revert the website release commit on `main`, re-run `node cloudflare/site-v2/build.mjs`, verify CI `TOEFL House V2 — Production Quality Gate` passes, and redeploy.
