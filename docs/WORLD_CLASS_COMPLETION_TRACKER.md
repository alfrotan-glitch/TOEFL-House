# THE TOEFL HOUSE — World-Class Website Master Transformation Tracker

**Canonical Domain:** `https://toeflhouse.com/`  
**Official Locales:** English (`en`, `/`), Afghan Dari (`fa-AF`, `/fa/`), Pashto (`ps-AF`, `/ps/`)  
**Active Working Branch:** `arena/f15a58a0-toefl-house`  
**Last Updated:** 2026-11-30 (UTC)

---

## Verified Engineering Metrics

| Metric / Gate | CI Ceiling / Target | Verified Value | Status |
|---|---|---|---|
| `cloudflare/pages-edge/worker.mjs` | `< 25,000` bytes | `21,213` bytes | **PASS** (`-3,787`B headroom) |
| `cloudflare/site-v2/dist/_worker.js` | `< 400,000` bytes | `352,016` bytes | **PASS** (`-47,984`B headroom; `-24,972`B vs baseline) |
| `cloudflare/site-v2/site.css` | `< 75,000` bytes | `73,179` bytes | **PASS** (`-1,821`B headroom; `-1,783`B vs baseline) |
| `cloudflare/site-v2/site.js` | `< 10,000` bytes | `9,386` bytes | **PASS** (`-614`B headroom) |
| Render-blocking stylesheets per page | `1` | `1` (`editorial.css` compiled into `V2_CSS`) | **PASS** |
| Offline Node.js V2 / Edge / Analytics / ERP Boundary Tests | `100%` pass | `149 / 149` passing (`0` failures) | **PASS** |
| ERP TypeScript (`tsc --noEmit`) + Vite 7 Production Bundle | `0` errors | `0` errors (`28` modules built) | **PASS** |

---

## Executive Phase Tracker (Phases 01–15)

| Phase | Title | Status | Key Files & Artifacts | Verification & Evidence |
|---|---|---|---|---|
| **Phase 01** | Comprehensive System Audit & Branch/PR Reconciliation | Completed | `docs/SYSTEM_AUDIT_PHASE_01.md`, `cloudflare/internal/cms-worker.js`, `cloudflare/internal/README.md`, `.gitignore` | Audited all 173 remote branches, 3 open PRs, 3 open issues; merged PR #95; closed superseded Draft PRs #67 & #61; converged unmerged ERP lineage (`01a07ac5` + `bbcd689`); removed 2.99 MB obsolete root `.patch`. |
| **Phase 02** | World-Class Software Architecture | Completed | `cloudflare/pages-edge/worker.mjs`, `cloudflare/site-v2/build.mjs`, `cloudflare/site-v2/landing.mjs`, `cloudflare/site-v2/erp-boundary-contract.mjs` | Parallelized `v2Cms` + `v2CampusDesignAvailable` + `v2ProgramComparison`, `WeakMap` service-binding memoization, gzip-packed static JSON/CSS (`_worker.js` `352,016`B `< 400KB`), strict public-vs-ERP separation. |
| **Phase 03** | Visual Identity & Design System (Red & White) | Completed | `cloudflare/site-v2/site.css`, `cloudflare/site-v2/editorial.css` | Deduplicated dead cascade overrides in `site.css` (`73,179`B `< 75KB`), normalized `editorial.css` strictly to the 23 approved Red/White/Neutral hex colors, full RTL/LTR harmony, honest photo vs architectural concept labeling. |
| **Phase 04** | Exceptional User Experience (UX) | Completed | `cloudflare/site-v2/landing.mjs`, `cloudflare/site-v2/study-tools.mjs`, `cloudflare/site-v2/detail.mjs`, `cloudflare/site-v2/site.js` | Side-by-side trilingual Program Comparison Matrix on `/`, `/fa/`, `/ps/`, frictionless course->admissions context handoff, no-email WhatsApp admissions, clear navigation across all 81 routes. |
| **Phase 05** | Academic Excellence & Complete Curriculum Coverage | Completed | `cloudflare/site-v2/study-tools.mjs`, `cloudflare/site-v2/detail.mjs`, `cloudflare/site-v2/general-english.mjs`, `cloudflare/site-v2/academic-english.mjs`, `cloudflare/site-v2/special-programs.mjs` | Full trilingual academic supplements (who it is for, 4 syllabus modules, assessment pathway, 3 FAQs) added for `professional-writing`, `teacher-training`, and `online-individual-zoom` alongside verified GE, EAP, Special Speaking, and TOEFL 2026 pages. |
| **Phase 06** | Premium Educational Platform & Interactive Study Tools | Completed | `cloudflare/site-v2/study-tools.mjs`, `cloudflare/site-v2/study-tools.js`, `cloudflare/site-v2/guides.mjs`, `cloudflare/site-v2/special-programs.mjs` | Interactive Post-Jan-2026 TOEFL iBT 1–6 Band Target Planner (`#toefl-band-planner`) + Informal Starting-Point & Pathway Advisor (`#pathway-advisor`) with explicit non-psychometric disclaimers, SSR reference fallbacks, and zero browser storage/PII. |
| **Phase 07** | Dominant Technical SEO | Completed | `cloudflare/pages-edge/worker.mjs`, `cloudflare/site-v2/landing.mjs`, `cloudflare/site-v2/detail.mjs`, `cloudflare/site-v2/guides.mjs` | Canonical `https://toeflhouse.com/`, 301 alias redirects, reciprocal `en`/`fa-AF`/`ps-AF`/`x-default` `hreflang`, 81-URL XML & text sitemaps, `EducationalOrganization` + `WebSite` + `ItemList` + `Course` + `FAQPage` + `Article` + `ContactPage` + `BreadcrumbList` JSON-LD. |
| **Phase 08** | GEO, AEO & AI Discoverability | Completed | `cloudflare/site-v2/llms-manifest.mjs`, `cloudflare/site-v2/build.mjs`, `cloudflare/pages-edge/worker.mjs` | Authoritative `/llms.txt` & `/llms-full.txt` institutional manifests (listing all 81 canonical trilingual routes, verified AFN fees, and 2026 TOEFL structure) + `301` alias redirects + preview `noindex`. |
| **Phase 09** | Digital Authority, Local Trust & Off-Site Alignment | Completed | `docs/DIGITAL_AUTHORITY_NAP_PLAYBOOK.md`, `cloudflare/site-v2/landing.mjs` | 100% NAP alignment across footer, admissions, JSON-LD, Google Maps CID (`13523662540834377854`), Place ID review link, Facebook, Instagram, WhatsApp, reception phone, and Etilaat Roz 2019 public archive. |
| **Phase 10** | Performance Engineering (CWV & Lighthouse) | Completed | `cloudflare/site-v2/site.css`, `cloudflare/site-v2/build.mjs`, `cloudflare/pages-edge/worker.mjs`, `cloudflare/site-v2/lighthouse-baseline.mjs` | Reserved `.admissions-formbox` `min-height` (`560px`/`525px`) for `0.000` CLS; eliminated second render-blocking `editorial.css` request; isolate-cached SHA-256 verified Vazirmatn WOFF2 with `ETag`/`304`; guarded `/assets/aistudio/*` immutable caching. |
| **Phase 11** | Security & Privacy (OWASP Hardening) | Completed | `cloudflare/site-v2/landing.mjs`, `cloudflare/site-v2/detail.mjs`, `cloudflare/pages-edge/worker.mjs`, `cloudflare/site-v2/public-content.mjs` | Added `Strict-Transport-Security` (`max-age=31536000; includeSubDomains`) and `Cross-Origin-Opener-Policy: same-origin` alongside strict CSP (zero `unsafe-inline`), `X-Frame-Options: DENY`, `nosniff`, and zero public PII storage. |
| **Phase 12** | Accessibility (WCAG 2.2 AA) & Internationalization | Completed | `cloudflare/site-v2/site.css`, `cloudflare/site-v2/editorial.css`, `cloudflare/site-v2/study-tools.mjs` | Contrast >= 4.5:1, >= 44px touch targets, `:focus-visible`, `forced-colors`, `prefers-reduced-motion`, `<bdi dir="ltr">` bidi isolation, natural Afghan Dari (`دانشگاه`, Unicode Peh `U+067E`), fluent Pashto (`پوهنتون`), international English. |
| **Phase 13** | Ethical Marketing, Conversion & Attribution | Completed | `cloudflare/site-v2/site.js`, `cloudflare/pages-edge/worker.mjs` | Sanitized UTM attribution (`utm_source`, `utm_campaign`) preserved across session and `/admissions/` language switches (`site.js` `9,386`B `< 10KB`), honest AFN pricing, zero dark patterns. |
| **Phase 14** | ERP Integration Readiness (Boundary Contracts) | Completed | `cloudflare/site-v2/erp-boundary-contract.mjs`, `docs/architecture/PUBLIC_WEB_ERP_INTEGRATION_CONTRACT.md`, `resources/js/academic.tsx`, `.github/workflows/erp-ci.yml` | Pure least-privilege DTO projection + stateless lead validator (`livePrivateExchangeEnabled: false`), fail-closed rejection of 35+ private ERP fields, full ERP TypeScript + PostgreSQL 16 CI workflow. |
| **Phase 15** | QA, Automated Testing, CI/CD, PR Merge & Branch Hygiene | Completed | `cloudflare/site-v2/tests/world-class-transformation.test.mjs`, `docs/OPERATIONS_BACKUP_ROLLBACK_RUNBOOK.md`, `CHANGELOG.md` | `149/149` unit & integration tests passing, full operations/backup/rollback runbook, PR CI verification, merge to `main`, issue closure, and stale remote branch cleanup. |

---

## 20-Dimension Quality Matrix

1. **Software Architecture** — Modular Edge SSR + lazy gzipped curriculum/guide bundles + isolated Laravel 12 DDD ERP modules
2. **Code Quality** — Zero inline JS/CSS, strict TypeScript (`tsc --noEmit`), deterministic HTML escaping, zero dead patch artifacts
3. **UI Design** — Editorial Red & White academic hierarchy, balanced typography, refined card/table/panel rhythm
4. **UX Design** — Goal finder, side-by-side program comparison, informal pathway advisor, 3-step no-email WhatsApp admissions
5. **Brand Identity** — Unified `The TOEFL House` / `تافل هوس`, verified 2013 Kabul heritage, approved 23-hex Red/White/Neutral system
6. **Academic Content** — Complete trilingual syllabi across all 7 offerings (GE, EAP, TOEFL 2026, Special Speaking, Professional Writing, Teacher Training, 1:1 Google Meet)
7. **Educational Experience** — 17 trilingual guides + 4 textbook companions + TOEFL 1–6 Band Planner + Pathway Advisor + interactive self-checks
8. **Performance** — Single-stylesheet critical path, 0.000 CLS admissions box, parallel edge I/O, isolate-memoized verified WOFF2 (`ETag`/`304`)
9. **Technical SEO** — 81 canonical URLs, 301 host redirects, reciprocal `hreflang`, rich multi-entity JSON-LD (`EducationalOrganization`, `WebSite`, `ItemList`, `Course`, `FAQPage`, `Article`, `ContactPage`, `BreadcrumbList`)
10. **Multilingual Experience** — Authentic English, Afghan Dari (`fa-AF`), and Pashto (`ps-AF`) with bidi `<bdi>` precision
11. **Security** — Strict CSP, HSTS, COOP, CORP, `X-Frame-Options: DENY`, `nosniff`, allowlisted CMS & ERP boundary projections
12. **Privacy** — Zero server-side student PII collection on public site, preview/404 analytics exclusion, cookie-free public UX
13. **Accessibility** — Semantic landmarks, keyboard navigation, skip links, focus rings, screen-reader live regions, WCAG 2.2 AA verified
14. **Marketing & Conversion** — Transparent verified AFN pricing, UTM campaign preservation, clear primary/secondary CTAs
15. **Mobile Experience** — Responsive 320px–1440px grids, sticky header with quick-apply CTA, touch-friendly >=44px controls, zero horizontal overflow
16. **Reliability** — Standalone fallback catalog survives complete D1 CMS outage; campus showcase fails closed if assets unavailable; `5xx` assets never cached
17. **Maintainability** — Deduplicated `site.css`, single source of truth for institutional metadata, automated CI quality gates for both Edge & ERP
18. **Scalability** — Edge-rendered stateless Worker (`352,016`B `< 400KB`) with immutable content-addressed asset caching
19. **Testing & Automation** — 149 Node unit/integration tests + ERP TypeScript/Vite/PostgreSQL CI + live 81-route + Axe WCAG + Lighthouse 13.6.0 suites
20. **Documentation** — System audit, tracker, ERP boundary contract, NAP authority playbook, internal CMS security README, operations/rollback runbook, and changelog
