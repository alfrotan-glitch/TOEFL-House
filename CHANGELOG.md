# Changelog — Project A: The TOEFL House Public Website

All notable changes to **Project A — The TOEFL House Public Website** (`https://toeflhouse.com/`) are documented in this file. **Project B — Institutional ERP** (independent Frappe Framework / ERPNext project) is maintained separately outside this public website runtime.

## [Unreleased] — 2026-12-08

### Fixed
- **Trilingual document-title register (`cloudflare/site-v2/landing.mjs`, `guides.mjs`, `detail.mjs`):** Replaced the hardcoded English `| The TOEFL House` title suffix with a localized `v2BrandTitle()` helper across institution hubs, guide pages and course fallbacks. All **62 Dari/Pashto** sitemap titles are now free of English brand/locale suffix leakage (30 pages previously leaked `| The TOEFL House` or `· Kabul`), and the English About hub no longer renders the duplicated title `About The TOEFL House | The TOEFL House`. Enforced by a full-sitemap sweep test in `landing.test.mjs`.
- **About hub structured data (`cloudflare/site-v2/landing.mjs`, `detail.mjs`):** `/about/` now publishes schema.org `AboutPage` (with `@id`, `about` and `isPartOf` enrichment) instead of a generic `CollectionPage`, without emitting a duplicate `WebPage` node; other hubs remain `CollectionPage`.
- **Measurement integrity (`cloudflare/site-v2/measurement-indicators.mjs`):** Removed stale hardcoded values reported as "measured" (`workerBytes: 387717`, `cssBytes: 86303`, "All 81 public routes"). Performance budgets now read live file sizes, and server-rendered HTML is verified by sweeping every served sitemap URL against the `PUBLIC_COUNT` route contract.

### Added
- **AI manifest institutional hubs (`cloudflare/site-v2/llms-manifest.mjs`):** `/llms.txt` Key Canonical Pages now lists the Programs, About, Faculty and Students hubs with locale-prefix guidance, and entity disambiguation additionally separates **My TOEFL House (Rawalpindi, Pakistan)** from The TOEFL House.
- **Sitemap lastmod for institutional hubs (`cloudflare/site-v2/content/seo-revisions.json`):** Editorial `2026-12-08` revision dates with evidence for `/programs/` and `/about/` in all three locales.
- **Compiled-worker comment stripping (`cloudflare/site-v2/build.mjs`):** Full-line comments are stripped from `dist/_worker.js` only after every build marker assertion passes, restoring ~4.8 KB of headroom under the hard `< 400,000` byte guard (395,185 B at release) without changing runtime behavior; validated by `node --check` and the full test suite.
- **Brand-search baseline & authority documentation:** `docs/COMPETITIVE_POSITIONING_AND_GROWTH_MEASUREMENT.md` §6 records the 2026-12-08 brand-SERP audit (official domain absent from brand results; Facebook #1 with legacy NAP; ConnectUB "Founded in 2014" discrepancy) plus new KPI rows; `docs/DIGITAL_AUTHORITY_NAP_PLAYBOOK.md` adds the *My TOEFL House* lookalike and directory discrepancy updates.

## [2026-11-30]

### Added
- **Interactive Trilingual Study Tools (`cloudflare/site-v2/study-tools.mjs`, `cloudflare/site-v2/study-tools.js`):**
  - Client-side, zero-PII **2026 TOEFL iBT 1–6 Band Target Planner** (with 0.5-band increments, CEFR `A1–C2`, and legacy `0–120` crosswalk) on `/courses/toefl-preparation/` and `/guides/toefl-ibt-2026/` across English, Afghan Dari (`fa-AF`), and Pashto (`ps-AF`).
  - Client-side **Self-Assessment Pathway Finder** on `/guides/` and `/admissions/` across all three languages, including live in-page prefill of the admissions form on `/admissions/`.
  - Collapsible **Program Comparison Matrix** across all 7 offerings on `/`, `/fa/`, and `/ps/`.
  - Trilingual academic curriculum supplements and `FAQPage` structured data for `professional-writing`, `teacher-training`, and `online-individual-zoom`.
- **Answer Engine & Generative Engine Optimization (`cloudflare/site-v2/llms-manifest.mjs`, `cloudflare/pages-edge/worker.mjs`):**
  - Added `/llms.txt` and `/llms-full.txt` plain-text institutional knowledge manifests with verified Dasht-e-Barchi campus details, confirmed AFN fees, canonical links, and an explicit scope note stating that publishing `/llms.txt` / `/llms-full.txt` does not guarantee indexing, citation, or discoverability by external AI systems.
  - Added `WebSite` and `FAQPage` JSON-LD schemas on homepages and `BreadcrumbList` JSON-LD on `/admissions/`.
- **Cloudflare Pages Direct-Upload Stagier (`cloudflare/site-v2/deploy-pages-direct.mjs`):**
  - Added hash-verified Direct-Upload bundler accounting for all 25 entries in `pages-static-manifest.json` (`19` active static assets staged + `6` retired Nov-9 SPA HTML shells intentionally excluded to preserve `503` isolation on `/tools/`), plus the `2` verified campus WebP assets and compiled `dist/_worker.js`, with conditional isolated Cloudflare Pages Preview and Production publication when `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID` are configured.
- **Frappe / ERPNext Boundary Contract (`cloudflare/site-v2/erp-boundary-contract.mjs`, `docs/architecture/PUBLIC_WEB_ERP_INTEGRATION_CONTRACT.md`):**
  - Defined explicit read-only public catalog projection and stateless inquiry draft validation (`v1-frappe-draft`) for future approved integration with the independent **Frappe Framework / ERPNext** ERP (`livePrivateExchangeEnabled: false`, zero shadow persistence).
- **Isolated Preview & Automated Release Gate (`cloudflare/site-v2/preview-server.mjs`, `cloudflare/site-v2/world-class-browser-qa.cjs`, `cloudflare/site-v2/isolated-preview-lighthouse.mjs`, `.github/workflows/toefl-v2-production-quality.yml`):**
  - Added zero-dependency isolated preview server (`0.0.0.0:8788`) with Brotli (`br`) and `gzip` text compression running compiled `dist/_worker.js` with verified `CAMPUS_ASSETS`, OFL `THDari` font, and read-only `CMS_DB` bindings.
  - Added automated CI release gate executing 81-route acceptance, 31 Axe-core WCAG 2.1/2.2 AA audits, 12 Playwright real-Chrome interactive study-tool E2E checks (`0` false preview conversion beacons), Dari & Pashto typography checks, and strict Lighthouse 13.6.0 mobile gates (`Performance >= 95`, `LCP <= 2,500 ms` across `/`, `/fa/`, `/ps/`, `/admissions/`, `/fa/admissions/`, and `/ps/admissions/`).
- **Governance & Operations Documentation:**
  - `docs/PR96_SCOPE_AUDIT_AND_CLASSIFICATION.md` (complete 598-file audit of closed PR #96).
  - `docs/DIGITAL_AUTHORITY_NAP_PLAYBOOK.md` and `docs/OPERATIONS_BACKUP_ROLLBACK_RUNBOOK.md`.

### Changed
- **Performance, RTL Hero Rhythm & Campus Cache Reliability (`cloudflare/site-v2/build.mjs`, `cloudflare/site-v2/site.css`, `cloudflare/site-v2/landing.mjs`, `cloudflare/pages-edge/worker.mjs`):**
  - Bundled `editorial.css` into `site.css` at build time (`1` consolidated stylesheet, `16.2 KB` Brotli), placed `<link rel="stylesheet">` first in `<head>`, hoisted `@font-face` (`THDari` Vazirmatn 33.003 + metric-matched `THDariFallback` `size-adjust: 106%`) to the top of `site.css`, eliminated Slow 4G mobile desktop-JPEG preload contention, and harmonized trilingual mobile `.hero-copy` rhythm — raising `/fa/` mobile Lighthouse 13.6.0 Performance to **`100` (`LCP 920 ms`)** and `/ps/` to **`99` (`LCP 918 ms`)** without hiding content.
  - Reserved `.admissions-formbox` minimum height to prevent Cumulative Layout Shift (`CLS`) during progressive form activation on `/admissions/`, `/fa/admissions/`, and `/ps/admissions/`.
  - Compressed embedded curriculum and guide payloads with lossless gzip + runtime `DecompressionStream("gzip")`, keeping `dist/_worker.js` (`356,686`B `< 400,000`B), `site.css` (`73,560`B `< 75,000`B), `site.js` (`9,386`B `< 10,000`B), and `pages-edge/worker.mjs` (`21,291`B `< 25,000`B) comfortably within edge budgets.
  - Replaced permanent positive caching in `v2CampusBindingCache` with bounded 60-second TTL (`V2_CAMPUS_CACHE_TTL_MS = 60000`) and immediate `v2InvalidateCampusCache(env)` eviction on upstream asset errors.
  - Aligned post-21-Jan-2026 ETS TOEFL iBT `1–6` (`0.5` increments) -> CEFR `A1–C2` band descriptors (`5.0 = C1`, `5.5 = C1–C2`) and synchronized `academicBridge` pathway recommendations directly with `academic-english` on `/admissions/`.
- **Security Hardening (`cloudflare/pages-edge/worker.mjs`, `cloudflare/site-v2/{landing,detail,guides}.mjs`):**
  - Enforced `Strict-Transport-Security: max-age=31536000; includeSubDomains` and `Cross-Origin-Opener-Policy: same-origin` alongside existing CSP, `X-Frame-Options: DENY`, and `X-Content-Type-Options: nosniff`.
