# Project A — Public Website Transformation & Release Gate Tracker

**System:** Project A — The TOEFL House Public Website (`https://toeflhouse.com/`)
**Repository:** `alfrotan-glitch/TOEFL-House` (`cloudflare/pages-edge/`, `cloudflare/site-v2/`, `cloudflare/analytics/`)
**ERP Boundary:** Project B is a separate, independent **Frappe Framework / ERPNext** system (`livePrivateExchangeEnabled: false`). Zero historical Laravel/React/PostgreSQL files in this repository are modified.

---

## 1. Website Objectives Matrix

| # | Website Objective | Key Artifacts | Verification Evidence |
|---:|---|---|---|
| **1** | **UI/UX & Brand Identity** | `cloudflare/site-v2/site.css`, `cloudflare/site-v2/editorial.css`, `cloudflare/site-v2/landing.mjs` | Cohesive editorial palette, verified variable OFL Arabic-script (`THDari` Vazirmatn 33.003) typography across Afghan Dari & Pashto (`91002c5`), zero horizontal overflow across `320px`, `390px`, `768px`, and `1280px`/`1440px`. |
| **2** | **Performance Engineering** | `cloudflare/site-v2/build.mjs`, `cloudflare/site-v2/site.css`, `cloudflare/site-v2/landing.mjs` | Consolidated `site.css` + `editorial.css` into **1** stylesheet (`-50%` render-blocking CSS round-trips), reserved `.admissions-formbox` height to eliminate `/admissions/` CLS shift, gzip-packed embedded curriculum/guide data (`dist/_worker.js` reduced from `376,988`B to `353,391`B), `WeakMap`-cached campus asset HEAD check. |
| **3** | **Academic Excellence & Program Comparison** | `cloudflare/site-v2/study-tools.mjs`, `cloudflare/site-v2/detail.mjs`, `cloudflare/site-v2/landing.mjs` | Trilingual Program Comparison Matrix on `/`, `/fa/`, `/ps/` plus structured curriculum modules & FAQs on `professional-writing`, `teacher-training`, and `online-individual-zoom` alongside `general-english`, `academic-english`, `toefl-preparation`, and `special-speaking`. |
| **4** | **Interactive Educational Tools** | `cloudflare/site-v2/study-tools.mjs`, `cloudflare/site-v2/study-tools.js` | Client-side, zero-PII **2026 TOEFL iBT 1–6 Band Target Planner** (CEFR + legacy 0–120 crosswalk) and **Self-Assessment Pathway Finder** on `/guides/` & `/admissions/` (with live in-page admissions form prefill). |
| **5** | **Multilingual Content Quality** | `cloudflare/site-v2/{landing,detail,guides,study-tools}.mjs` | Complete English (`en`), Afghan Dari (`fa-AF`), and Pashto (`ps-AF`) parity across all **81** public routes (`0` occurrences of Pashto `پوهنتون` in `/fa/*`; `تافل هوس` branding enforced). |
| **6** | **SEO, GEO & AEO** | `cloudflare/site-v2/llms-manifest.mjs`, `cloudflare/pages-edge/worker.mjs` | `EducationalOrganization`, `WebSite`, `ItemList`, `Course`, `Offer`, `FAQPage`, `Article`, `ContactPage`, and `BreadcrumbList` JSON-LD plus `/llms.txt` & `/llms-full.txt` institutional manifests. |
| **7** | **Local & International Discoverability** | `docs/DIGITAL_AUTHORITY_NAP_PLAYBOOK.md` | Verified Dasht-e-Barchi, Kabul NAP alignment + transparent tracking of external directory reconciliation (`Issue #94` kept open pending owner-authorized edits). |
| **8** | **Accessibility (WCAG 2.1/2.2 AA)** | `cloudflare/site-v2/site.css`, `cloudflare/site-v2/site.js`, `cloudflare/site-v2/accessibility-audit.cjs` | Skip links, logical RTL/LTR focus rings, Escape-key menu focus return, `>= 44px` mobile touch targets, `aria-live="polite"` tool outputs, verified by real-Chrome Axe-core audits. |
| **9** | **Security & Privacy** | `cloudflare/pages-edge/worker.mjs`, `cloudflare/site-v2/{landing,detail,guides}.mjs` | Strict CSP, `Strict-Transport-Security`, `Cross-Origin-Opener-Policy: same-origin`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, cookie-free anonymous analytics, zero PII stored. |
| **10** | **Admissions & Conversion Optimization** | `cloudflare/site-v2/site.js`, `cloudflare/site-v2/detail.mjs` | Above-the-fold mobile admissions form (`y < 570` at `390x844`), live verified AFN tuition preview, anonymous UTM attribution preservation across language switches, in-page Pathway Finder prefill. |
| **11** | **Clean Architecture & Frappe / ERPNext Boundary** | `cloudflare/site-v2/erp-boundary-contract.mjs`, `docs/architecture/PUBLIC_WEB_ERP_INTEGRATION_CONTRACT.md` | Strict independence between Project A (Public Website) and Project B (Frappe Framework / ERPNext); `livePrivateExchangeEnabled: false`; zero second ERP or shadow database. |
| **12** | **Automated Quality Assurance & Preview Gate** | `cloudflare/site-v2/preview-server.mjs`, `cloudflare/site-v2/world-class-browser-qa.cjs`, `cloudflare/site-v2/isolated-preview-lighthouse.mjs`, `.github/workflows/toefl-v2-production-quality.yml` | 146 offline Node unit/security tests + isolated preview CI gate running 81-route acceptance, Playwright Chrome E2E, Axe WCAG AA, Dari typography, and before/after Lighthouse 13.6.0 mobile benchmarks. |

---

## 2. Mandatory Release Gate Checklist

- [x] PR #96 (`080bbc4`) closed unmerged and preserved at `refs/pull/96/head`; all **598** files audited in `docs/PR96_SCOPE_AUDIT_AND_CLASSIFICATION.md`.
- [x] Clean website-only branch state restored directly from `origin/main` (`95d607d`); zero Laravel, PHP, Composer, React ERP, PostgreSQL, or historical `.patch` modifications.
- [x] HTTP 404 failures investigated and resolved (`cloudflare/short-alias/*` untouched so retired `admissions-copy-cleanup-2026.toeflhouse.pages.dev` workflow is not triggered; all 81 routes return HTTP 200).
- [x] All **81** public routes (`27` EN + `27` Dari + `27` Pashto) verified.
- [x] All **324** exact alias `301` redirects (`toeflhouse.pages.dev` & `www.toeflhouse.com` × `81` routes × `GET`/`HEAD`) preserved and verified.
- [x] Existing `CMS_DB`, `CAMPUS_ASSETS`, `ASSETS`, `LEGACY_CMS`, and Cloudflare Web Analytics bindings preserved.
- [x] Unrelated open GitHub issues (`#94`, `#25`, `#1`) left open with zero premature `Closes` directives.
