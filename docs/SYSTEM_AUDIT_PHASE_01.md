# Phase 01 — Complete Monorepo, Edge & Institutional ERP System Audit

**Audit Date:** 2026-11-30 (UTC)
**Repository:** `alfrotan-glitch/TOEFL-House`
**Active Integration Branch:** `arena/f15a58a0-toefl-house`

---

## 1. Dual-System Monorepo Topology

`TOEFL-House` houses two strictly separated institutional systems in one governed repository:

| Plane | Runtime & Stack | Primary Paths | Public Exposure |
|---|---|---|---|
| **Public Website & Edge V2** | Cloudflare Pages Worker (`_worker.js`), D1 (`CMS_DB` read-only), R2/KV campus assets, Vanilla ES2022 + Progressive Enhancement | `cloudflare/pages-edge/`, `cloudflare/site-v2/`, `cloudflare/analytics/`, `cloudflare/short-alias/`, `cloudflare/cms-readiness/` | Public at `https://toeflhouse.com` (`en`, `fa-AF`, `ps-AF`) — **zero student/staff PII stored or accepted** |
| **Internal Public-Copy CMS** | Isolated Cloudflare Worker (`LEGACY_CMS` service binding) + PBKDF2-SHA256 + TOTP 2FA + D1 | `cloudflare/internal/cms-worker.js`, `cloudflare/internal/README.md` | Staff-only `/admin` endpoints (`private, no-store`, `noindex`); read-only public JSON via `CMS_DB` |
| **Institutional ERP (Modular Monolith)** | Laravel 12.67 (`php ^8.2`), PostgreSQL 16 (`btree_gist`, `pgcrypto`), React 19 + TypeScript 5.9 + Vite 7 | `app/`, `bootstrap/`, `config/`, `database/`, `resources/`, `routes/`, `tests/`, `docs/adr/` | **Strictly private internal system** — zero live runtime coupling to `toeflhouse.com` |

---

## 2. Pull Request, Issue & 173-Branch Census

### 2.1 Open Pull Requests Audited & Resolved
| PR | Branch | Finding | Disposition |
|---|---|---|---|
| **#95** | `chore/lighthouse-baseline-audit` | Clean 2-file Lighthouse 13.6.0 baseline harness (`390x844`, `1.5x` CPU throttle) with all checks green. | **Merged** into `main` (`95d607d`) |
| **#67** | `fix/dari-pashto-font-coverage-20261124` | Superseded by PR #91 (which already shipped `THDari` / `vazirmatn-33.003.woff2` with SHA-256 verification on `main`). Merging #67 would have overwritten newer V2 routes. | **Closed** with architectural explanation |
| **#61** | `arena/ac3605a7-toefl-house` | Draft PR from an older commit that conflicted with `main`'s intentional `503 Service Unavailable` retirement of `/tools/`. Valuable trilingual study-planner concepts were cleanly re-authored inside `/guides/` and `/courses/toefl-preparation/` without reviving `/tools/`. | **Closed** as superseded |

### 2.2 Open Issues Audited
| Issue | Title | Root Cause & Resolution |
|---|---|---|
| **#94** | `[Audit] Establish Lighthouse performance baseline for V2 routes` | Resolved by merging PR #95 (`95d607d`) and shipping Phase 02 CLS/CSS/edge optimizations. |
| **#25** | `Commit legacy CMS internal Worker source to repository` | Resolved by auditing `origin/legacy-cms-internal-20261122:cloudflare/internal/cms-worker.js` (confirming zero hardcoded credentials) and committing it with `cloudflare/internal/README.md`. |
| **#1** | `Audit and clean up stale/unmerged branches` | Audited all **173** remote branches: `main` + active session branch `arena/f15a58a0-toefl-house` + 171 historical branches (46 Cloudflare/V2 branches already merged or superseded on `main`, and 125 historical ERP branches whose complete lineage converges in `01a07ac5` + `bbcd689`). |

### 2.3 Cloudflare Pages Direct-Upload Discovery (Critical Safety Finding)
Inspection of Cloudflare Pages deployments vs. GitHub branches proved that `toeflhouse.pages.dev` uses **Direct Upload** (`wrangler pages deploy`), **not** automatic per-branch Git builds. Preview subdomains such as `restore-public-site-20261122.toeflhouse.pages.dev` and `recovery-final-preview-20261.toeflhouse.pages.dev` are immutable uploaded deployments independent of remote Git branch refs—making GitHub remote branch pruning 100% safe for live preview QA gates.

---

## 3. Baseline Bottlenecks Identified & Remediated

1. **Admissions CLS (`~0.145` -> `0.000`):** `#assessment-fields` swaps from `hidden` to visible when `site.js` runs. Reserved `.admissions-formbox { min-height: 560px }` (`525px` on `<=760px`) so below-the-fold sections do not shift.
2. **Dual Render-Blocking CSS Waterfall (`2` requests -> `1`):** Homepages and all 54 guide pages previously loaded both `site.css` and `editorial.css` synchronously in `<head>`, and short-alias Workers blocked `editorial.css`. Normalized `editorial.css` to the 23-hex Red/White/Neutral palette and compiled it directly into `V2_CSS` (`/__th/v2/site.css`), eliminating the extra render-blocking round-trip while keeping `/__th/v2/editorial.css` live for cached HTML.
3. **Worker Bundle & CSS Override Bloat:** Deduplicated dead cascade overrides in `site.css` (`74,962`B -> `73,179`B `< 75,000`B) and gzip-packed static JSON/CSS payloads in `build.mjs`, shrinking `dist/_worker.js` from `376,988`B down to `352,016`B (`< 400,000`B) even after adding full trilingual study tools, 7-course syllabus parity, JSON-LD `FAQPage`/`WebSite`, and `/llms.txt` + `/llms-full.txt`.
4. **Edge Subrequest & Asset Cache Bottlenecks:**
   - Parallelized `v2Cms(env)` + `v2CampusDesignAvailable(request, env)` + `v2ProgramComparison(locale)` in `v2Home` and memoized verified campus bindings via `WeakMap`.
   - Memoized SHA-256-verified `vazirmatn-33.003.woff2` bytes in `serveDariFont` with `ETag` and `304 Not Modified`.
   - Fixed `pages-edge/worker.mjs` so `/assets/aistudio/*` only applies `Cache-Control: public, max-age=31536000, immutable` when `legacyResponse.ok` is `true` (never caching transient `502`/`503` responses).
5. **ERP Convergence & Strict Type Safety:** Merged `origin/arena/01a07ac5-toefl-house` (Academic Delivery, Enrollment, Attendance, Assessment & Completion) and cherry-picked `bbcd689` (Teacher Portal), resolved `resources/js/app.tsx` cleanly, fixed 3 strict TypeScript null-narrowing checks in `resources/js/academic.tsx`, and added `.github/workflows/erp-ci.yml`.
