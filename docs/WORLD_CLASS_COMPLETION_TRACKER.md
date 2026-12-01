# Project A — Public Website Transformation, Qualification & Release Gate Tracker

**System:** Project A — The TOEFL House Public Website (`https://toeflhouse.com/`)  
**Repository:** `alfrotan-glitch/TOEFL-House` (`cloudflare/pages-edge/`, `cloudflare/site-v2/`, `cloudflare/analytics/`)  
**Active draft PR:** [#99](https://github.com/alfrotan-glitch/TOEFL-House/pull/99), branch `arena/8cfe9d62-toefl-house`, based on main `296a522cdc29e4eadb6db707334f3554cdf3f951`. PR #98 was merged; #96 and #97 were closed unmerged.
**ERP Boundary:** Project B is a separate, independent **Frappe Framework / ERPNext** system (`livePrivateExchangeEnabled: false`). Zero historical Laravel/PHP/React/PostgreSQL files (`570` files) or `.patch` artifacts in this repository are modified or deleted.

---

> **Current release status: BLOCKED.** This document's earlier performance and quality results are historical, not acceptance evidence for the current candidate. The old uploader did not verify downloaded bytes against the historical provider IDs; local preview is synthetic and does not establish production CMS privacy, preview isolation or live accessibility. See `docs/RELEASE_HOLD_AND_PREVIEW.md`. The uploader now fails closed and the legacy browser/Lighthouse release gate deliberately fails until independent isolation is in place.

## Current acceptance and package record (supersedes historical assertions below)

The following classifications describe the candidate, not production. Historical sections 1–5 retain their original measurements and checklist for traceability; their “verified”, “pass”, “qualified”, fee and curriculum assertions are **not current production acceptance or independent evidence of owner approval**. The latest observed PR CI at `035b58a815a67d4312dfe0d904e16665b05e0b74` passed compile/test, validate and verify-live; the isolation gate intentionally failed, with deployment, WCAG and archive jobs skipped. Results for later commits must be checked separately.

**Subsequent CI observation at `a000b86550394f99a6c2ffaaad0eda620b0de7a4`:** compile/test, edge-safety, conversion Worker, validate and verify-live passed. Run `46718473364` reports synthetic browser smoke, 81-route acceptance, trilingual navigation and General English acceptance as passing in check-run annotations, then the explicit `Release blocked` fail-closed step failed; WCAG release, deploy, archive and post-release jobs were skipped. GitHub log download returned EOF, so this observation relies on job/check annotations rather than the full log. These CI checks do not qualify production. Later documentation-only commits require their own CI status.

| Area | Current classification | Evidence / remaining limitation |
| --- | --- | --- |
| Attribution privacy remediation | IMPLEMENTED — VERIFICATION PENDING | Synthetic tests below pass; independent privacy/operational review, isolated deployed verification, coordinated website and separate conversion Worker release remain outstanding. |
| Public CMS privacy | BLOCKED BY EXTERNAL DEPENDENCY | The endpoint's denylist is not a privacy boundary; unknown fields and media require authorized field/value classification, consumer compatibility and isolated binding review. Offline shape counts are not a privacy classifier. No production records were exported or modified. |
| Asset provenance and publication | BLOCKED BY EXTERNAL DEPENDENCY | Historical provider IDs, missing original index bytes, migration/rollback evidence and independent preview isolation are unresolved. Direct upload intentionally fails closed. |
| Routes and functionality | PARTIALLY COMPLETE | Synthetic suite checks 81 public routes and 324 alias GET/HEAD redirects; browser smoke covers 243 route/viewport views and representative trilingual flows, not actual production or all possible interaction paths. |
| Accessibility, multilingual/RTL | PARTIALLY COMPLETE | Nine synthetic axe scans and sample flows are not a full WCAG 2.2 AA audit, assistive-technology review or production sign-off. |
| Performance and discoverability | IMPLEMENTED — VERIFICATION PENDING | Historical Lighthouse measurements below are laboratory observations for earlier revisions, not current comparable medians or field LCP/INP/CLS. Current isolated Lighthouse, real-user evidence and SEO/GEO/AEO review remain outstanding; manifests cannot guarantee indexing or citation. |
| Academic and institutional claims | PARTIALLY COMPLETE | ETS 2026 score-scale guidance was checked against ETS. Other curriculum, fee, date, statistics and outcome claims need authoritative, current verification; observed public content does not establish their truth or approval. Do not change fees or policies without authorization. |
| ERP integration | NOT APPLICABLE — JUSTIFIED | Separate Frappe/ERPNext ERP; no private integration is authorized. No historical Laravel/React/PostgreSQL system work is included. |
| Production release | BLOCKED BY EXTERNAL DEPENDENCY | Candidate diff review, current main and CI, reproducible full artifact and digest, independently isolated Cloudflare preview, complete acceptance, known-good rollback, authorized deployment and independent post-release checks are all required. Neither local preview nor old CI proves deployment. |

### P1 — unclassified attribution values in click storage and propagation

- **Verified defect:** At parent `035b58a815a67d4312dfe0d904e16665b05e0b74`, syntax-only validation allowed arbitrary name-like and phone-like synthetic labels in `source`, `campaign` and `course`; a mock D1 `/e` invocation stored them. Client code also carried similar inputs into session storage, language links and WhatsApp drafts. This demonstrates a possible privacy exposure, **not** that sensitive records exist in production. A regex cannot determine whether a string is personal data.
- **Objective and scope:** Reduce arbitrary-value propagation without disabling clicks, admissions destinations, course attribution or the existing public Qaws campaign. Files: `cloudflare/analytics/{attribution-policy.mjs,worker.mjs,README.md,tests/worker.test.mjs}`, `cloudflare/pages-edge/{worker.mjs,tests/course-attribution.test.mjs}`, `cloudflare/site-v2/{build.mjs,site.js,tests/online-admissions-format.test.mjs}`. Browser harness navigation synchronization is in `cloudflare/site-v2/synthetic-preview-browser.cjs`.
- **Implementation:** A shared fixed set of source, campaign and seven course categories is embedded in website scripts and independently enforced in the conversion Worker. Unknown nonempty analytics values group as `other`; missing values get defaults; unknown URL attribution is excluded from site state/links/drafts, and existing session state is sanitized on access. No arbitrary values are copied to storage by these paths. Error logs no longer include conversion exceptions. Fixed categories are a conservative proposal, not a claim of owner approval. Legitimate unlisted campaigns lose individual attribution while redirects and aggregate clicks remain; review the policy and reporting impact before release.
- **Acceptance / evidence:** At code revision `8c19de9ed807cb229cc704ed3cbff7b7dab2e6f5`, offline site, edge and analytics suite excluding the live-recovery test passed **172/172**, including synthetic identifiers across all four conversion endpoints, known campaigns/courses, old session values and draft/link filtering; the suite exercises 81 routes and 324 aliases. At browser-harness revision `1d4fa8e9e8c2b5c6a66f6e5d271a6cdcbda3978b`, Chromium synthetic preview passed **81 routes × 3 widths, 9 axe scans, 6 planner, 3 advisor and 3 practice flows, zero observed external/write attempts**. A prior smoke run failed when it read the newly navigated page before deferred scripts finished; the harness now waits for `load` before the same assertions, and the rerun passed. This does not prove absence of races in production.
- **Artifact / deployment:** Local compiled `_worker.js` SHA-256 `ff8132bba5933053d2a77f8bff5dd09f0057222328ee28715040755fe8bf1428`; build date is embedded, so this single digest does not prove reproducibility or qualify the full deployable package. Website and conversion Worker are separate deployment units; neither was deployed here. Past D1 rows, original URLs, browser history and provider/access logs are unchanged and may need an authorized retention/privacy review. A fixed set does not prove anonymity or eliminate indirect identification. User must still choose whether to send a WhatsApp draft.
- **Rollback:** Candidate source can be reverted as a cohesive package, but reverting privacy controls would reintroduce the defect; any deployed rollback requires a separately approved safe plan and independently verified artifacts.

### Other candidate packages previously checked

- **IMPLEMENTED — VERIFICATION PENDING:** synthetic-only preview guards and fail-closed direct uploader at `b980f4a`; the preview remains unauthenticated and is not an isolation boundary. No release hold was removed.
- **IMPLEMENTED — VERIFICATION PENDING:** online-to-campus advisor synchronization at `07dda87`; targeted unit and trilingual synthetic-browser flows pass.
- **IMPLEMENTED — VERIFICATION PENDING:** localized planner units, bidirectional number isolation, ETS score reference and JavaScript-failure fallback at `85dc3ee`; representative offline and browser tests pass, not complete accessibility acceptance.
- **PARTIALLY COMPLETE:** offline CMS structural comparison and error-log reduction at `035b58a`; shape comparison returns counts only and neither validates values nor authorizes publication.

---

## Historical record — earlier candidate measurements and claims

## 1. Website Objectives & Qualification Matrix

| # | Website Objective | Key Artifacts | Independent Verification Evidence |
|---:|---|---|---|
| **1** | **RTL Homepage Performance (`>= 95`, `LCP <= 2.5 s`) & Font Optimization** | `cloudflare/site-v2/site.css`, `cloudflare/site-v2/landing.mjs`, `cloudflare/site-v2/detail.mjs`, `cloudflare/site-v2/preview-server.mjs` | CSS-first `<head>` ordering, top-of-stylesheet `@font-face` (`THDari` Vazirmatn 33.003 + metric-matched `THDariFallback` `size-adjust: 106%`), native high-priority RTL font preload without mobile desktop-JPEG preload contention, harmonized trilingual above-the-fold mobile `.hero-copy` (`min-height: 730px`), and Brotli (`br`)/`gzip` text compression. Verified on GitHub Actions Check Run `142401839513` (Lighthouse 13.6.0 Mobile `390×844`): **`/` `100` (`LCP 908 ms`)**, **`/fa/` `100` (`LCP 920 ms`)**, **`/ps/` `99` (`LCP 918 ms`)**, **`/admissions/` `100` (`LCP 914 ms`)**, **`/fa/admissions/` `100` (`LCP 1,826 ms`)**, **`/ps/admissions/` `100` (`LCP 909 ms`)** — zero hidden content. |
| **2** | **Campus Asset Cache Reliability** | `cloudflare/site-v2/landing.mjs`, `cloudflare/pages-edge/worker.mjs`, `cloudflare/site-v2/tests/world-class-transformation.test.mjs` | Replaced permanent positive caching in `v2CampusBindingCache` with bounded **60-second TTL** (`V2_CAMPUS_CACHE_TTL_MS = 60000`) plus immediate `v2InvalidateCampusCache(env)` eviction whenever `campusPublicAsset` or upstream `CAMPUS_ASSETS`/`ASSETS` fails or returns non-WebP. Verified by dedicated unit failure-injection tests (`148/148` passing). |
| **3** | **Academic Accuracy, Post-21-Jan-2026 ETS `1–6` Scale & `/llms*.txt` Honesty** | `cloudflare/site-v2/study-tools.mjs`, `cloudflare/site-v2/llms-manifest.mjs`, `cloudflare/site-v2/detail.mjs` | Verified curriculum facts (`Got it!`, `Active Skills for Reading`, `Contemporary Topics`, `Longman Academic Writing Series`), verified AFN fees (`AFN 500` Pre-Starter, `AFN 1,000` Starter–Prep 3, `AFN 2,000` Special Speaking; unconfirmed courses direct to admissions), post-21-Jan-2026 ETS TOEFL iBT **`1–6` (`0.5` increments) -> CEFR `A1–C2`** band mapping with legacy `0–120` transition context, `academicBridge` pathway syncing directly to `academic-english` on `/admissions/`, and explicit non-guarantee disclaimer in `/llms.txt`, `/llms-full.txt`, and `docs/DIGITAL_AUTHORITY_NAP_PLAYBOOK.md` (*publishing `/llms.txt` or `/llms-full.txt` does NOT guarantee indexing, citation, or discoverability by external AI systems*). |
| **4** | **Trilingual Design, UX & Interactive Study Tools** | `cloudflare/site-v2/study-tools.mjs`, `cloudflare/site-v2/study-tools.js`, `cloudflare/site-v2/world-class-browser-qa.cjs` | Audited visual consistency across all `16` page templates and `12` viewport combinations (`320px`, `390px`, `768px`, `1440px` × `en`/`fa-AF`/`ps-AF`), zero horizontal overflow, interactive **2026 TOEFL iBT 1–6 Band Target Planner**, **Self-Assessment Pathway Finder** (with live `/admissions/` select prefill), collapsible **Program Comparison Matrix**, and context-preserving trilingual switcher (`12/12` E2E tool flows passing in Check Run `142401839513`). |
| **5** | **Security, WCAG 2.1/2.2 AA & 81-Route / 324-Redirect Qualification** | `cloudflare/pages-edge/worker.mjs`, `cloudflare/site-v2/accessibility-audit.cjs`, `cloudflare/site-v2/production-full-acceptance.mjs` | All **81** canonical routes (`27` EN + `27` Dari + `27` Pashto) return `200 OK` with valid rating-free JSON-LD; all **324** exact alias redirects (`toeflhouse.pages.dev` & `www.toeflhouse.com` × `81` × `GET`/`HEAD` -> `301`); **31/31** real-Chrome Axe WCAG 2.1 A/AA audits pass with `0` critical/serious violations; preview enforces `X-Robots-Tag: noindex`, `403` read-only mutation guard, and **`0` false conversion beacons** (`previewConversionEventsIntercepted: 0`). |
| **6** | **Strict Frappe / ERPNext Architectural Separation** | `cloudflare/site-v2/erp-boundary-contract.mjs`, `docs/architecture/PUBLIC_WEB_ERP_INTEGRATION_CONTRACT.md` | Project A (Public Website) is strictly decoupled from Project B (independent **Frappe Framework / ERPNext** ERP, `livePrivateExchangeEnabled: false`). Zero historical Laravel/React/PostgreSQL files modified (`0` non-website files in `git diff origin/main...HEAD`). |
| **7** | **Cloudflare Pages Direct-Upload Gate** | `cloudflare/site-v2/deploy-pages-direct.mjs` | **Blocked:** independent byte-level asset provenance, preview binding isolation, privacy review and rollback verification are required before publishing. |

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

Direct-upload staging and publication are **blocked**, regardless of credentials or target. Prior reports of asset verification and ready-to-publish bundles did not demonstrate equivalence to the historical provider IDs. Do not publish old staging artifacts. Follow the independent migration and isolation requirements in `docs/RELEASE_HOLD_AND_PREVIEW.md`; no cutover has been authorized by these synthetic checks.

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
