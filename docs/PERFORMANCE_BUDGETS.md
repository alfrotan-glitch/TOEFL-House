# TOEFL House Public Website — Performance Budgets & Verification Guide

**Scope:** Public Cloudflare Pages (Direct Upload) website in `cloudflare/site-v2/` and `cloudflare/pages-edge/` (`https://toeflhouse.com`). Does **not** govern the auth-only Laravel ERP application at the repository root.
**Source of truth:** [`cloudflare/site-v2/performance-budgets.json`](../cloudflare/site-v2/performance-budgets.json)
**Gate script:** [`cloudflare/site-v2/performance-budget-check.mjs`](../cloudflare/site-v2/performance-budget-check.mjs)
**Baseline commit:** `7c02fdc32d5f33ca05f45c7d559850fc2de185a2` (`main`, 93 canonical routes)

---

## 1. What the Existing `400 KB` Limit Measures (and Does Not Measure)

The legacy CI check:

```bash
test $(wc -c < cloudflare/site-v2/dist/_worker.js) -lt 400000
```

measures the **raw uncompressed UTF-8 byte size on disk** of the **compiled server-side Cloudflare Pages Advanced Mode Worker** (`dist/_worker.js`).

- **It is NOT downloaded by website visitors.** `dist/_worker.js` executes strictly at Cloudflare's edge to server-render HTML for all 93 canonical English, Dari (`fa-AF`), and Pashto (`ps-AF`) routes, serve fingerprinted assets, enforce security headers/redirects, and read optional D1 CMS data.
- **Why it is ~384–398 KB:** `cloudflare/site-v2/build.mjs` embeds all trilingual editorial copy, 7 course modules, 17 guides, study tools data, minified CSS, client JS, and `brand.webp` inside a single zero-dependency Worker script (so routes render without external origin calls).
- **What visitors actually download:** On a cold English homepage (`/`), a browser makes **6 HTTP requests** totaling **~43.4 KB** of Worker-served initial transfer (Brotli-11: HTML `6,973 B` + CSS `18,195 B` + `site.js` `3,054 B` + `engagement-v1.js` `1,332 B` + `brand.webp` `13,814 B`), plus the single eager preloaded hero WebP (`/assets/aistudio/campus-640_c222a08a.webp`, measured from the Direct Upload stage report in CI) and the deferred Cloudflare Web Analytics beacon on production. Below-the-fold campus images (`loading="lazy"`) and the announcement `<video preload="none">` are deferred.
- **Note on Cloudflare's own Worker limit:** Cloudflare counts **compressed** Worker upload size (3 MiB Free / 10 MiB Paid). `dist/_worker.js` is `216,285 B` gzip-9 (`193,521 B` Brotli-11) — well below Cloudflare's platform limit.
- **Note on `450 KB`:** Forensic search across `7c02fdc`, GitHub PRs/issues, and the latest 40 commit messages found **zero** references to a `450 KB` / `450,000`-byte budget.
- **Legacy blind spot closed (`site.css` vs served CSS):** The legacy `test $(wc -c < cloudflare/site-v2/site.css) -lt 75000` check measured only `site.css` (`74,766 B`), ignoring `editorial.css` (`39,442 B`), which `build.mjs` appends into the render-blocking `/__th/v2/site.css` bundle (`110,744 B` minified / `21,246 B` gzip-9 / `18,195 B` Brotli-11). Both `editorial.css` and the combined served bundle are now explicitly budgeted.

---

## 2. The New Layered Budget Model

All 4 legacy raw-byte guards are **preserved intact** (never relaxed). On top of them, `performance-budgets.json` separates **six distinct measurement layers**:

| Layer | Examples | Transferred to Visitor? | Metrics Enforced |
| --- | --- | --- | --- |
| **1. Legacy raw guards** | `worker.mjs < 25,000`, `dist/_worker.js < 400,000`, `site.css < 75,000`, `site.js < 10,000` | Only `site.js` (compressed) | Raw UTF-8 bytes (`<`) |
| **2. Server Worker** | `dist/_worker.js`, `worker.mjs` | **No** | Raw, gzip-9, Brotli-11 |
| **3. Global assets & caching** | `site.css` bundle, `editorial.css`, `site.js`, `engagement-v1.js`, `study-tools.js`, `mini-practice.js`, `brand.webp`, `Vazirmatn-33.003.woff2` | Yes (route/locale dependent) | Raw, gzip-9, Brotli-11 (exact raw for WebP/WOFF2), `?v=` fingerprint, `immutable` only on matching hash, font SHA-256 |
| **4. Route-aware initial budgets** | 24 profiles across `en`, `fa`, `ps` (covering 100% of `PUBLIC_PATHS` + 3 future-ready `optionalWhenEmpty` `/faculty/<id>/` profiles) | **Yes** | HTML, initial CSS, initial 1P JS (plus route allowlists for `study-tools.js` and `mini-practice.js`), fonts (`0 B` on EN; `111,152 B` preloaded on FA/PS), eager images, total known initial transfer (gzip-9 & Brotli-11), preview/prod third-party policy |
| **5. Deferred resources** | `loading="lazy"` images, `toefl-campus-{640,1536}.webp`, `<video preload="none">` | Only on scroll/interaction | Kept out of initial transfer totals; verified lazy/preload=`none`/explicit `width` & `height` |
| **6. Direct Upload artifact** | `dist/pages-direct-upload/` (`--stage-report` in CI) | Subset only (19 legacy/manifest assets + 2 campus WebPs) | Exact manifest membership (catches unexpected/missing files), total deployment bytes, real upstream hero image sizes |

### Core Web Vitals Targets (Lab vs Field)

- **Field p75 targets (real users):** `LCP <= 2.5 s`, `INP <= 200 ms`, `CLS <= 0.1`. **Status:** *insufficient field data in-repo* — no CrUX or RUM p75 dataset is committed. Do not equate Lighthouse scores with real-user p75 metrics.
- **Mandatory CI lab gates** (`isolated-preview-lighthouse.mjs`, reading `performance-budgets.json`, using **TBT** as the lab proxy for **INP**):
  - **Mobile (`mobileSlow4G`, `390×844`):** Performance `>= 95`, LCP `<= 2,500 ms`, CLS `<= 0.05`, TBT `<= 200 ms`, Accessibility `>= 98`, Best Practices `>= 95` (15 routes across all 5 families × EN/FA/PS).
  - **Desktop (`desktopDense4G`, `1350×940`):** Performance `>= 98`, LCP `<= 1,200 ms`, CLS `<= 0.05`, TBT `<= 100 ms`, Accessibility `>= 98`, Best Practices `>= 95` (5 representative routes).
  - Preview runs also assert `is-crawlable === 0` (`X-Robots-Tag: noindex` isolation), which yields a Lighthouse SEO score of `69` while all 7 content SEO audits pass at `1.0`.

---

## 3. Measurement Methodology & Compression Caveat

- `performance-budget-check.mjs` computes deterministic **gzip level 9** and **Brotli quality 11** via Node's built-in `node:zlib` (zero external dependencies) across all 93 canonical routes on both production (`https://toeflhouse.com`) and preview (`https://preview.toeflhouse.pages.dev`) origins.
- Binary already-compressed assets (`.webp`, `.woff2`) are counted at their exact raw byte length (never double-compressed).
- The local preview server (`preview-server.mjs`) dynamically compresses with Brotli quality 5 / gzip level 6, so Lighthouse `transferBytes` is slightly higher than deterministic Brotli-11 (plus HTTP response headers and Chromium's built-in `data:image/svg+xml` `<video>` shadow-DOM icons, which add 6 zero-byte entries to Lighthouse's request list).
- Note on inner gzip+base64 packing inside `dist/_worker.js`: gzip-packing `V2_COPY` and `V2_DETAIL_LABELS` saved `14,894 B` of raw UTF-8 (`398,421 -> 383,527 B`) while increasing outer gzip-9 by `+940 B` (`215,345 -> 216,285 B`) due to base64 entropy — a deliberate tradeoff to preserve raw headroom under the legacy `< 400,000 B` guard without affecting browser payloads.

---

## 4. Running Audits Locally

```bash
# 1. Build the compiled Worker
node cloudflare/site-v2/build.mjs

# 2. Run the deterministic 93-route performance budget & policy gate (~5 s)
node cloudflare/site-v2/performance-budget-check.mjs

# 3. Emit machine-readable JSON report (or verify a Direct Upload stage report)
node cloudflare/site-v2/performance-budget-check.mjs --out /tmp/perf-report.json
node cloudflare/site-v2/performance-budget-check.mjs \
  --stage-report cloudflare/site-v2/dist/pages-direct-upload-report.json

# 4. Run budget regression unit tests (includes synthetic failure & artifact tests)
node --test cloudflare/site-v2/tests/performance-budgets.test.mjs

# 5. Run interleaved baseline vs candidate HTTP timing check
TOEFL_PERF_CANDIDATE=http://127.0.0.1:8788 node cloudflare/pages-edge/performance.mjs

# 6. Run mobile + desktop isolated preview Lighthouse gate (requires preview-server on :8788
#    and lighthouse@13.6.0 + chrome-launcher@1.2.0 in /tmp/toefl-lighthouse)
CHROME_PATH=/usr/bin/google-chrome TOEFL_QA_BASE=http://127.0.0.1:8788 \
  node cloudflare/site-v2/isolated-preview-lighthouse.mjs
```

---

## 5. Interpreting CI Failures

Both `.github/workflows/toefl-v2-production-quality.yml` and `.github/workflows/toefl-v2-design.yml` execute `performance-budget-check.mjs`. Every failure line specifies:

```text
route=/fa/courses/toefl-preparation/ | category=initial-js | file=/__th/v2/mini-practice.js | metric=routeAllowlist | actual=loaded | allowed=not allowed on this route
```

| Category | Meaning | First Fix to Check |
| --- | --- | --- |
| `legacy-guard` / `compiled-worker` | Raw or compressed Worker/source exceeded limit | Move large static JSON behind `gzipStaticJson` / `gzipLazyGlobal`, or check accidental duplication. |
| `html` / `total-initial-transfer` | One or more routes grew past profile tolerance | Inspect the printed `route` and diff SSR markup; move non-critical assets to `loading="lazy"`. |
| `initial-css` | `site.css` + `editorial.css` exceeded cap | Remove dead/duplicate rules in `editorial.css` or `site.css`. |
| `initial-js` | Script size or `routeAllowlist` breached | Keep `study-tools.js` and `mini-practice.js` restricted to routes that actually mount those widgets; keep all scripts `defer`. |
| `cache-policy` | Missing `?v=` hash or `immutable` on unversioned URL | Ensure `build.mjs` injects `?v=<12-hex>` and `worker.mjs` `versioned` regex allows the path. |
| `fonts` | Missing preload on FA/PS or leaked preload on EN | Keep `vazirmatn-33.003.woff2` preloaded strictly when `locale !== "en"`. |
| `third-party` / `preview-isolation` | Unapproved external script or preview leak | Only `static.cloudflareinsights.com/beacon.min.js` is allowed, on canonical production only. |
| `unexpected-artifact` / `missing-artifact` / `upstream-asset` | Direct Upload staging diverged from `pages-static-manifest.json` or an upstream image grew | Audit `deploy-pages-direct.mjs` output and `pages-static-manifest.json`. |

---

## 6. Justified Budget-Change Process

**Never silently raise a budget threshold or disable a gate to make CI pass.** If a reviewed feature or editorial expansion genuinely requires more bytes:

1. Optimize first (lazy-load, route-scope scripts, reuse existing cached assets, remove unused CSS).
2. Measure exact before/after raw, gzip-9, and Brotli-11 sizes via `performance-budget-check.mjs --json`.
3. Update the relevant `baseline`, `max`, `measuredAt`, and `rationale` fields in `cloudflare/site-v2/performance-budgets.json`.
4. Document the before/after table and user-facing justification in the PR description and obtain explicit reviewer approval.

---

## 7. Evaluated, Intentionally Deferred Opportunities

These were measured during the audit and intentionally deferred because they modify binary assets, external font coverage, or security-tested cache contracts:

- **`brand.webp` downscaling:** Currently `600×287` (`13,814 B`), rendered at `48×48` in the header. Resizing to `96×96` or `144×144` WebP would save ~10 KB on every cold route once design confirms the asset (also update `brand.webp` SHA/dimensions tests).
- **`Vazirmatn-33.003.woff2` subsetting:** Currently `111,152 B` variable font (`wght 100..900`). Subsetting to weights actually rendered (`400..800`) and verified Dari/Pashto Unicode codepoints (preserving `پ`, `چ`, `ژ`, `گ`, `ک`, `ی`, `ۀ`, `ټ`, `ځ`, `څ`, `ډ`, `ړ`, `ږ`, `ښ`, `ګ`, `ڼ`, `ې`, `ۍ`, ZWNJ) requires explicit glyph-coverage verification before changing the pinned SHA-256 in `worker.mjs`.
- **HTML CDN caching (`s-maxage` / `stale-while-revalidate`):** Public HTML currently sends `no-cache, no-store, must-revalidate` (enforced by `world-class-transformation.test.mjs`) to ensure immediate CMS freshness and strict privacy boundaries. Revisit only after adding D1 cache-purge hooks and updating that security test deliberately.
