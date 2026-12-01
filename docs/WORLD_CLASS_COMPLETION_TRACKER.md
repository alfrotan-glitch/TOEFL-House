# Project A — Public Website Transformation, Qualification & Release Gate Tracker

**System:** Project A — The TOEFL House Public Website (`https://toeflhouse.com/`)  
**Repository:** `alfrotan-glitch/TOEFL-House` (`cloudflare/pages-edge/`, `cloudflare/site-v2/`, `cloudflare/analytics/`)  
**Active Replacement PR:** **PR #98** (`https://github.com/alfrotan-glitch/TOEFL-House/pull/98`, `arena/cf0e9d43-toefl-house` -> `main`, resumed directly from verified commit `d63919bee264c63c285f59f2b88e317020d5180f` after superseded PR #97 was closed)  
**ERP Boundary:** Project B is a separate, independent **Frappe Framework / ERPNext** system (`livePrivateExchangeEnabled: false`). Zero historical Laravel/PHP/React/PostgreSQL files (`570` files) or `.patch` artifacts in this repository are modified or deleted.

---

## 1. Website Objectives & Qualification Matrix

| # | Website Objective | Key Artifacts | Independent Verification Evidence |
|---:|---|---|---|
| **1** | **RTL Homepage Performance (`>= 95`, `LCP <= 2.5 s`) & Font Optimization** | `cloudflare/site-v2/site.css`, `cloudflare/site-v2/landing.mjs`, `cloudflare/site-v2/detail.mjs`, `cloudflare/site-v2/preview-server.mjs` | CSS-first `<head>` ordering, top-of-stylesheet `@font-face` (`THDari` Vazirmatn 33.003 + metric-matched `THDariFallback` `size-adjust: 106%`), native high-priority RTL font preload without mobile desktop-JPEG preload contention, harmonized trilingual above-the-fold mobile `.hero-copy` (`min-height: 730px`), and Brotli (`br`)/`gzip` text compression. Verified on GitHub Actions Check Run `142401839513` (Lighthouse 13.6.0 Mobile `390×844`): **`/` `100` (`LCP 908 ms`)**, **`/fa/` `100` (`LCP 920 ms`)**, **`/ps/` `99` (`LCP 918 ms`)**, **`/admissions/` `100` (`LCP 914 ms`)**, **`/fa/admissions/` `100` (`LCP 1,826 ms`)**, **`/ps/admissions/` `100` (`LCP 909 ms`)** — zero hidden content. |
| **2** | **Campus Asset Cache Reliability** | `cloudflare/site-v2/landing.mjs`, `cloudflare/pages-edge/worker.mjs`, `cloudflare/site-v2/tests/world-class-transformation.test.mjs` | Replaced permanent positive caching in `v2CampusBindingCache` with bounded **60-second TTL** (`V2_CAMPUS_CACHE_TTL_MS = 60000`) plus immediate `v2InvalidateCampusCache(env)` eviction whenever `campusPublicAsset` or upstream `CAMPUS_ASSETS`/`ASSETS` fails or returns non-WebP. Verified by dedicated unit failure-injection tests (`148/148` passing). |
| **3** | **Academic Accuracy, Post-21-Jan-2026 ETS `1–6` Scale & `/llms*.txt` Honesty** | `cloudflare/site-v2/study-tools.mjs`, `cloudflare/site-v2/llms-manifest.mjs`, `cloudflare/site-v2/detail.mjs` | Verified curriculum facts (`Got it!`, `Active Skills for Reading`, `Contemporary Topics`, `Longman Academic Writing Series`), verified AFN fees (`AFN 500` Pre-Starter, `AFN 1,000` Starter–Prep 3, `AFN 2,000` Special Speaking; unconfirmed courses direct to admissions), post-21-Jan-2026 ETS TOEFL iBT **`1–6` (`0.5` increments) -> CEFR `A1–C2`** band mapping with legacy `0–120` transition context, `academicBridge` pathway syncing directly to `academic-english` on `/admissions/`, and explicit non-guarantee disclaimer in `/llms.txt`, `/llms-full.txt`, and `docs/DIGITAL_AUTHORITY_NAP_PLAYBOOK.md` (*publishing `/llms.txt` or `/llms-full.txt` does NOT guarantee indexing, citation, or discoverability by external AI systems*). |
| **4** | **Trilingual Design, UX & Interactive Study Tools** | `cloudflare/site-v2/study-tools.mjs`, `cloudflare/site-v2/study-tools.js`, `cloudflare/site-v2/world-class-browser-qa.cjs` | Audited visual consistency across all `16` page templates and `12` viewport combinations (`320px`, `390px`, `768px`, `1440px` × `en`/`fa-AF`/`ps-AF`), zero horizontal overflow, interactive **2026 TOEFL iBT 1–6 Band Target Planner**, **Self-Assessment Pathway Finder** (with live `/admissions/` select prefill), collapsible **Program Comparison Matrix**, and context-preserving trilingual switcher (`12/12` E2E tool flows passing in Check Run `142401839513`). |
| **5** | **Security, WCAG 2.1/2.2 AA & 81-Route / 324-Redirect Qualification** | `cloudflare/pages-edge/worker.mjs`, `cloudflare/site-v2/accessibility-audit.cjs`, `cloudflare/site-v2/production-full-acceptance.mjs` | All **81** canonical routes (`27` EN + `27` Dari + `27` Pashto) return `200 OK` with valid rating-free JSON-LD; all **324** exact alias redirects (`toeflhouse.pages.dev` & `www.toeflhouse.com` × `81` × `GET`/`HEAD` -> `301`); **31/31** real-Chrome Axe WCAG 2.1 A/AA audits pass with `0` critical/serious violations; preview enforces `X-Robots-Tag: noindex`, `403` read-only mutation guard, and **`0` false conversion beacons** (`previewConversionEventsIntercepted: 0`). |
| **6** | **Strict Frappe / ERPNext Architectural Separation** | `cloudflare/site-v2/erp-boundary-contract.mjs`, `docs/architecture/PUBLIC_WEB_ERP_INTEGRATION_CONTRACT.md` | Project A (Public Website) is strictly decoupled from Project B (independent **Frappe Framework / ERPNext** ERP, `livePrivateExchangeEnabled: false`). Zero historical Laravel/React/PostgreSQL files modified (`0` non-website files in `git diff origin/main...HEAD`). |
| **7** | **Cloudflare Pages Direct-Upload Staging & Publication Gate** | `cloudflare/site-v2/deploy-pages-direct.mjs`, `.github/workflows/toefl-v2-production-quality.yml`, `docs/OPERATIONS_BACKUP_ROLLBACK_RUNBOOK.md` | Automated Direct-Upload stager accounts for all `25` entries in `pages-static-manifest.json` (`19` active static assets verified from live/recovery upstreams + `6` retired Nov-9 SPA HTML shells intentionally excluded so `/tools/` fails closed with `503`, plus `2` repo-verified campus WebP files + compiled `_worker.js`) without mutating `CMS_DB`, `CAMPUS_ASSETS`, or `LEGACY_CMS` bindings. Automated Preview/Production publication executes via Wrangler Direct Upload whenever `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` are configured in GitHub Actions secrets or operator CLI. |

---

## 2. Mobile Lighthouse 13.6.0 Before / After Benchmark Evidence

Measured on identical GitHub Actions `ubuntu-24.04` runners (`390×844` mobile emulation, `deviceScaleFactor: 1`, `throttlingMethod: "simulate"` Slow 4G):

| Route | Locale | Pre-Optimization (`d63919b`, Run `46510571037`) | `origin/main` Baseline (`95d607d`, Run `46576903143`) | Qualified Candidate (`bc8cb64`, Check Run `142401839513`) | Gate (`Perf >= 95`, `LCP <= 2500 ms`) |
|---|---|---|---|---|---|
| `/` | `en` | Perf **100** · LCP `1,205 ms` · CLS `0` | Perf **100** · LCP `946 ms` · CLS `0` | **Perf 100** · FCP `908 ms` · **LCP `908 ms`** · CLS `0` · TBT `0 ms` | **PASS** |
| `/fa/` | `fa-AF` (RTL) | Perf **89** · LCP `3,681 ms` · CLS `0` | Perf **94** · LCP `3,090 ms` · CLS `0` | **Perf 100** · FCP `920 ms` · **LCP `920 ms`** · CLS `0` · TBT `0 ms` | **PASS (`+11` pts vs `d63919b`, `-2,761 ms` LCP)** |
| `/ps/` | `ps-AF` (RTL) | Perf **90** · LCP `3,603 ms` · CLS `0` | Perf **94** · LCP `3,081 ms` · CLS `0` | **Perf 99** · FCP `918 ms` · **LCP `918 ms`** · CLS `0` · TBT `127 ms` | **PASS (`+9` pts vs `d63919b`, `-2,685 ms` LCP)** |
| `/admissions/` | `en` | Perf **100** · LCP `1,203 ms` · CLS `0` | Perf **100** · LCP `909 ms` · CLS `0` | **Perf 100** · FCP `914 ms` · **LCP `914 ms`** · CLS `0` · TBT `10 ms` | **PASS** |
| `/fa/admissions/` | `fa-AF` (RTL) | Perf **100** · LCP `1,217 ms` | Perf **99** (`86` peak CLS flake `0.2833`) · LCP `1,957 ms` | **Perf 100** · FCP `917 ms` · **LCP `1,826 ms`** · CLS `0.032` · TBT `0 ms` | **PASS** |
| `/ps/admissions/` | `ps-AF` (RTL) | Perf **100** · LCP `1,206 ms` | Perf **100** · LCP `906 ms` · CLS `0.0028` | **Perf 100** · FCP `909 ms` · **LCP `909 ms`** · CLS `0.0284` · TBT `0 ms` | **PASS** |

All 6 routes achieved **Accessibility `100`**, **Best Practices `100`**, **`0` render-blocking stylesheet waterfalls beyond consolidated `site.css`**, and verified preview `noindex` isolation (`previewNoindexVerified: true`).

---

## 3. Compiled Edge Bundle & Byte Budget Verification

| Artifact | Actual Size | Strict CI Cap | Headroom |
|---|---:|---:|---:|
| `cloudflare/pages-edge/worker.mjs` | **`21,291` B** | `< 25,000` B | `3,709` B |
| `cloudflare/site-v2/dist/_worker.js` | **`356,686` B** (`assetRevision: "ab18320736e2"`) | `< 400,000` B | `43,314` B |
| `cloudflare/site-v2/site.css` (source) | **`73,560` B** (`16.2 KB` Brotli w/ `editorial.css`) | `< 75,000` B | `1,440` B |
| `cloudflare/site-v2/site.js` | **`9,386` B** (`3.5 KB` Brotli) | `< 10,000` B | `614` B |

---

## 4. Cloudflare Pages Direct-Upload & Production Publication Record

- **Repository / Sandbox Credential Audit:** Neither GitHub Actions repository secrets (`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`) nor sandbox Cloudflare credentials are currently provisioned in this repository environment; Cloudflare Pages is not connected via the GitHub App (`gh api repos/alfrotan-glitch/TOEFL-House/deployments` returns `[]` — historical deployments were published via Direct Upload).
- **Automated Staging Artifact (`toefl-v2-direct-upload-bundle`):** Every CI run compiles `cloudflare/site-v2/dist/_worker.js`, verifies all `25` entries of `cloudflare/website-verification/pages-static-manifest.json` (`19` active static assets staged from verified upstreams + `6` retired Nov-9 SPA HTML shells intentionally excluded to keep `/tools/` safely disabled at HTTP `503`), stages the `2` verified campus WebP assets (`/assets/campus/toefl-campus-640.webp` and `/assets/campus/toefl-campus-1536.webp`), and uploads the ready-to-publish Direct-Upload bundle + SHA-256 manifest report.
- **One-Command Operator Preview & Production Cutover:**
  1. **Isolated Cloudflare Pages Preview:**  
     `CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... DEPLOY_TARGET=preview node cloudflare/site-v2/deploy-pages-direct.mjs`  
     *(Publishes `--branch=preview-qual-<sha8>` without touching D1/Service bindings, then automatically verifies all 81 routes return `200 OK` + `X-Robots-Tag: noindex`, `/fa/tools/` returns `503`, and `POST /api/content` returns `403`.)*
  2. **Production Cutover (`https://toeflhouse.com/`):**  
     `CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... DEPLOY_TARGET=production node cloudflare/site-v2/deploy-pages-direct.mjs`  
     *(Records `previousProductionDeploymentId` for instant rollback per `docs/OPERATIONS_BACKUP_ROLLBACK_RUNBOOK.md`, deploys the exact verified bundle to `--branch=main`, and verifies all 81 canonical production routes + absence of `noindex`.)*

---

## 5. Mandatory Release Gate Checklist

- [x] PR #96 (`080bbc4`) closed unmerged and preserved at `refs/pull/96/head`; all **598** files audited in `docs/PR96_SCOPE_AUDIT_AND_CLASSIFICATION.md`.
- [x] Superseded PR #97 closed cleanly and resumed without recreating work on **PR #98** (`arena/cf0e9d43-toefl-house` -> `main`), preserving all 28 website-only improvements from `d63919bee264c63c285f59f2b88e317020d5180f`.
- [x] Zero Laravel, PHP, Composer, React ERP, PostgreSQL, or historical `01a07134-adf7-78dc-bef0-87e200b6a359.patch` modifications.
- [x] Unrelated open GitHub issues (`#94`, `#25`, `#1`) left open with zero premature `Closes` directives.
- [x] Dari (`/fa/`) and Pashto (`/ps/`) mobile Lighthouse 13.6.0 Performance **100** / **99** (`>= 95`) and LCP **`920 ms`** / **`918 ms`** (`<= 2,500 ms`) achieved without hiding content.
- [x] `v2CampusBindingCache` upgraded to bounded 60s TTL + immediate failure invalidation.
- [x] All **81** public routes, **324** exact alias `301` redirects, **31** Axe WCAG 2.1 A/AA browser audits, **12** interactive study-tool E2E flows, and **148/148** unit/edge/analytics tests passing.
- [x] Existing `CMS_DB`, `CAMPUS_ASSETS`, `ASSETS`, `LEGACY_CMS`, and Cloudflare Web Analytics bindings preserved.
