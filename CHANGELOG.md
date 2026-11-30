# Changelog

All notable architectural, educational, performance, security, and institutional ERP changes in `TOEFL-House` are documented in this file.

## [2.1.0] — 2026-11-30 — World-Class Trilingual Platform & Converged Institutional ERP

### Public Website & Edge Performance (`cloudflare/site-v2/`, `cloudflare/pages-edge/`)
- **Single-Stylesheet Critical Path & CSS Deduplication:** Removed dead cascade overrides in `site.css` (`74,962`B -> `73,179`B `< 75,000`B), normalized `editorial.css` to the strict 23-hex Red/White/Neutral brand palette, and bundled `editorial.css` into compiled `V2_CSS` (`/__th/v2/site.css`), eliminating the second render-blocking CSS waterfall across all homepages and 54 learning guides while preserving `/__th/v2/editorial.css` for cached HTML.
- **Zero-CLS Admissions Geometry:** Reserved responsive `min-height` on `.admissions-formbox` (`560px` desktop / `525px` mobile) to eliminate layout shift when progressive enhancement reveals `#assessment-fields`.
- **Compact Gzip-Packed Worker Bundle:** Added shared `DecompressionStream("gzip")` unpacking in `build.mjs` for `V2_GENERAL_ENGLISH`, `V2_STUDY_DATA`, and `V2_CSS`, reducing `dist/_worker.js` from `376,988` bytes to `352,016` bytes (`47,984` bytes below the 400 KB limit).
- **Edge Subrequest & Font Optimization:** Parallelized `v2Cms`, `v2CampusDesignAvailable` (with `WeakMap` binding memoization), and `v2ProgramComparison` in `v2Home`; added isolate-memory caching plus `ETag` / `304 Not Modified` to `serveDariFont` (`vazirmatn-33.003.woff2`); guarded `LEGACY_CMS` `/assets/aistudio/*` immutable caching so upstream `5xx` errors are never cached (`Cache-Control: no-store`).

### Academic Depth, Interactive Study Tools & Trilingual Content (`en`, `fa-AF`, `ps-AF`)
- **Homepage Side-by-Side Program Comparison Matrix:** Added an accessible trilingual comparison table inside `#programs` covering all 7 offerings (General English, EAP, TOEFL iBT Preparation, Special Speaking, Professional Writing, Teacher Training, and Private 1-to-1 Google Meet Classes) with verified AFN tuition and honest *"Confirm with admissions"* notes where fees vary.
- **Complete 7-Course Curriculum Parity:** Authored full trilingual syllabus modules, prerequisites, evaluation pathways, and FAQs for `professional-writing`, `teacher-training`, and `online-individual-zoom` (`study-tools.mjs` + `detail.mjs`).
- **Interactive Post-Jan-2026 TOEFL iBT 1–6 Band Target Planner:** Added a zero-PII, zero-storage progressive-enhancement planner (`#toefl-band-planner` + `/__th/v2/study-tools.js`) on `/courses/toefl-preparation/` and `/guides/toefl-ibt-2026/`, mapping section targets (`1.0`–`6.0`) to rounded half-band overall scores, CEFR levels (`A1`–`C2`), and transitional `0–120` reference ranges with an SSR reference table fallback.
- **Informal Pathway & Starting-Point Advisor:** Added a trilingual orientation tool (`#pathway-advisor`) on `/guides/`, `/fa/guides/`, and `/ps/guides/` with an explicit non-psychometric disclaimer directing learners to the free academic placement assessment.

### Technical SEO, Structured Data, GEO/AEO & Security Hardening
- **Expanded JSON-LD Graph:** Added `WebSite` and `FAQPage` schemas on `/`, `/fa/`, and `/ps/`; `FAQPage` schemas across all 21 localized course pages (`7 courses × 3 locales`); `Offer` metadata for verified AFN courses; and `BreadcrumbList` on `/admissions/`.
- **AI & Answer-Engine Manifests (`/llms.txt`, `/llms-full.txt`):** Published factual, zero-PII institutional manifests at `https://toeflhouse.com/llms.txt` and `https://toeflhouse.com/llms-full.txt` with canonical 301 redirects from `www.toeflhouse.com` and `toeflhouse.pages.dev` and `noindex` headers on preview hosts.
- **Defense-in-Depth HTTP Headers:** Added `Strict-Transport-Security: max-age=31536000; includeSubDomains` and `Cross-Origin-Opener-Policy: same-origin` alongside existing strict CSP (`style-src 'self'`, zero inline styles/scripts), `X-Frame-Options: DENY`, and `X-Content-Type-Options: nosniff`.
- **Internal CMS Source Archival (Issue #25):** Audited and committed `cloudflare/internal/cms-worker.js` with security boundary documentation in `cloudflare/internal/README.md`.
- **Attribution Continuity:** Preserved sanitized `utm_source` and `utm_campaign` query parameters across `/admissions/` language switches in `site.js` (`9,386`B `< 10,000`B).

### Institutional ERP Convergence & Public-Private Boundary Contract
- **Complete ERP Lineage Convergence:** Merged `arena/01a07ac5-toefl-house` (Academic Delivery, Enrollment, Waitlist, Attendance, Assessment & Graduation) and cherry-picked `bbcd689` (Teacher Operations Portal), resolving strict TypeScript narrowing in `resources/js/academic.tsx` (`tsc --noEmit` + `vite build` 100% clean) and adding `.github/workflows/erp-ci.yml`.
- **ERP <-> Public Web Boundary Contract:** Added `cloudflare/site-v2/erp-boundary-contract.mjs` (`livePrivateExchangeEnabled: false`) and `docs/architecture/PUBLIC_WEB_ERP_INTEGRATION_CONTRACT.md` enforcing fail-closed rejection of any private ERP student, staff, financial, or credential fields.
