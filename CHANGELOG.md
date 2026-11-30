# Changelog — Project A: The TOEFL House Public Website

All notable changes to **Project A — The TOEFL House Public Website** (`https://toeflhouse.com/`) are documented in this file. **Project B — Institutional ERP** (independent Frappe Framework / ERPNext project) is maintained separately outside this public website runtime.

## [Unreleased] — 2026-11-30

### Added
- **Interactive Trilingual Study Tools (`cloudflare/site-v2/study-tools.mjs`, `cloudflare/site-v2/study-tools.js`):**
  - Client-side, zero-PII **2026 TOEFL iBT 1–6 Band Target Planner** (with 0.5-band increments, CEFR `A1–C2`, and legacy `0–120` crosswalk) on `/courses/toefl-preparation/` and `/guides/toefl-ibt-2026/` across English, Afghan Dari (`fa-AF`), and Pashto (`ps-AF`).
  - Client-side **Self-Assessment Pathway Finder** on `/guides/` and `/admissions/` across all three languages, including live in-page prefill of the admissions form on `/admissions/`.
  - Collapsible **Program Comparison Matrix** across all 7 offerings on `/`, `/fa/`, and `/ps/`.
  - Trilingual academic curriculum supplements and `FAQPage` structured data for `professional-writing`, `teacher-training`, and `online-individual-zoom`.
- **Answer Engine & Generative Engine Optimization (`cloudflare/site-v2/llms-manifest.mjs`, `cloudflare/pages-edge/worker.mjs`):**
  - Added `/llms.txt` and `/llms-full.txt` plain-text institutional knowledge manifests with verified Dasht-e-Barchi campus details, confirmed AFN fees, and canonical links.
  - Added `WebSite` and `FAQPage` JSON-LD schemas on homepages and `BreadcrumbList` JSON-LD on `/admissions/`.
- **Frappe / ERPNext Boundary Contract (`cloudflare/site-v2/erp-boundary-contract.mjs`, `docs/architecture/PUBLIC_WEB_ERP_INTEGRATION_CONTRACT.md`):**
  - Defined explicit read-only public catalog projection and stateless inquiry draft validation (`v1-frappe-draft`) for future approved integration with the independent **Frappe Framework / ERPNext** ERP (`livePrivateExchangeEnabled: false`, zero shadow persistence).
- **Isolated Preview & Automated Release Gate (`cloudflare/site-v2/preview-server.mjs`, `cloudflare/site-v2/world-class-browser-qa.cjs`, `cloudflare/site-v2/isolated-preview-lighthouse.mjs`, `.github/workflows/toefl-v2-production-quality.yml`):**
  - Added zero-dependency isolated preview server (`0.0.0.0:8788`) running compiled `dist/_worker.js` with verified `CAMPUS_ASSETS`, OFL `THDari` font, and read-only `CMS_DB` bindings.
  - Added automated CI release gate executing 81-route acceptance, Playwright real-Chrome E2E, Axe-core WCAG 2.1/2.2 AA audits, Dari typography checks, and same-runner `origin/main` vs candidate Lighthouse 13.6.0 mobile benchmarks.
- **Governance & Operations Documentation:**
  - `docs/PR96_SCOPE_AUDIT_AND_CLASSIFICATION.md` (complete 598-file audit of closed PR #96).
  - `docs/DIGITAL_AUTHORITY_NAP_PLAYBOOK.md` and `docs/OPERATIONS_BACKUP_ROLLBACK_RUNBOOK.md`.

### Changed
- **Performance & Core Web Vitals (`cloudflare/site-v2/build.mjs`, `cloudflare/site-v2/site.css`, `cloudflare/site-v2/landing.mjs`):**
  - Bundled `editorial.css` into `site.css` at build time, reducing render-blocking stylesheet requests per page from `2` to `1`.
  - Reserved `.admissions-formbox` minimum height to prevent Cumulative Layout Shift (`CLS`) during progressive form activation on `/admissions/`, `/fa/admissions/`, and `/ps/admissions/`.
  - Compressed embedded curriculum and guide payloads with lossless gzip + runtime `DecompressionStream("gzip")`, reducing compiled `dist/_worker.js` from `376,988` bytes to `353,391` bytes (`-23,597` bytes) while keeping `site.css` (`73,179`B `< 75,000`B), `site.js` (`9,386`B `< 10,000`B), and `pages-edge/worker.mjs` (`21,213`B `< 25,000`B) comfortably within edge budgets.
  - Added `WeakMap` memoization for campus showcase `HEAD` checks per binding instance.
- **Security Hardening (`cloudflare/pages-edge/worker.mjs`, `cloudflare/site-v2/{landing,detail,guides}.mjs`):**
  - Enforced `Strict-Transport-Security: max-age=31536000; includeSubDomains` and `Cross-Origin-Opener-Policy: same-origin` alongside existing CSP, `X-Frame-Options: DENY`, and `X-Content-Type-Options: nosniff`.
