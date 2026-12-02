# Website release status

**Official website:** https://toeflhouse.com/  
**Release:** BLOCKED — candidate PR #99; production is unchanged.  
**Verified production source:** `6f688ae310aa96e300db19c57af399abd5019b55` (Cloudflare deploy stage succeeded, checked 2026-12-02).  
**Main at verification:** `296a522cdc29e4eadb6db707334f3554cdf3f951`.  
**Candidate evidence:** 192 offline tests reported at `3783a5b`; exact latest CI still required. Cloudflare deployment metadata matches all 25 historical asset provider IDs, not independently verified bytes.  
**Google:** owner supplied Search Console evidence of successful sitemap with 81 discovered URLs and available homepage; indexing not yet confirmed.

Candidate engineering: the signed-snapshot build option now supplies public SSR and API without accessing private CMS_DB when a trusted signature is present. No production trust keys or approved content are configured. Legacy build remains unqualified, and draft media compatibility is unresolved. At `3625ede`, redesign safety passed 162/162 including signed build isolation; five of six CI workflows passed, release hold remains.

Asset integrity verification now reproduces the official provider hash for the 18 public static paths; seven HTML/content paths are excluded pending review. CI 46822346947 verified 18/18, zero mismatches or unavailable responses; SHA-256 and sizes recorded in the existing asset disposition inventory. Seven excluded paths still require qualification.

Release gates: approved public CMS values and consumer parity; coordinated conversion privacy; complete asset/rollback integrity; isolated real preview and exact-candidate acceptance. See [release hold](RELEASE_HOLD_AND_PREVIEW.md). Previous reports and scores remain in Git history, not current acceptance claims.

### Operational blocker work — code revision `3783a5b2ecc5aab161e53c17e564b602f0a98113`

**Status: PARTIALLY COMPLETE; no release authorization.** Offline suite at this revision: **192/192** excluding live-recovery test. With `SOURCE_DATE_EPOCH=1796083200`, Worker SHA-256 is `ff8132bba5933053d2a77f8bff5dd09f0057222328ee28715040755fe8bf1428`; the epoch is a test input, not evidence of a production build date. Runtime Worker bytes are the same as previously tested, but no new production or real Cloudflare preview acceptance is implied. At parent `f040a3be9dbc3d1da8886e6c11013b44e76de38d`, compile/test, edge, analytics, validate and verify-live passed; job `142909620836` annotations show the explicit release hold after synthetic checks and release/deploy jobs skipped. Current revision CI must be separately checked.

**Additional CI finding — resolved DNS diagnosis: the obsolete smoke target did not resolve. The public-only canonical probe was committed at `dcd01f1`; its CI is not yet confirmed. CMS publication verification remains separately blocked.

- **Public CMS:** Expanded the draft-2 schema to validate bounded timetable and contact fields, with synthetic negative tests and comparative SSR/API fixture checks. `signed-public-snapshot.mjs` adds actual Ed25519 verification of schema- and digest-bound approval; no trusted keys are configured, no production route is changed, and caller-supplied keys are not a trust authority. The recommended simple architecture is a reviewed, signed public-only snapshot bundled with the site, no new database; an authenticated publication process, key management, compatibility migration for media and other legacy fields, and SSR/API integration remain required. Existing private CMS reads and denylist endpoint are unchanged and are **not privacy-qualified**.
- **Assets:** `cloudflare/website-verification/asset-dispositions.json` classifies each of the 25 historical paths as **unresolved**, with a path-specific proposed disposition; a test ensures complete one-to-one coverage of the unchanged provider manifest. This is not a claim that all assets must be recovered indefinitely. Three `index.html` shells are used by `v2ServeLegacyTools`, so treating them as obsolete without compatible replacement would break that functionality. Three historical 404 shells are *candidates* for retirement after direct-path/consumer and rollback review. Other paths need byte/consumer verification or an approved compatible replacement, rather than invented historical hashes. Campus showcase images are authorized design-visualization additions, not substitutes for the existing campus photograph; candidate local hashes were checked against repository references, not independently established originals. Complete package and known-good rollback remain unverified.
- **Discoverability:** Added deterministic offline checks for all 81 canonical tags, reciprocal `en`/`fa-AF`/`ps-AF`/`x-default` links in HTML and sitemap, exact 81-entry XML/text sitemap, robots rules and 324 alias GET/HEAD redirects preserving campaign query. The user reports Search Console on 2026-12-01 showed sitemap Success, 81 discovered URLs and homepage available to Google, with indexing pending; this is **user-reported, not independently reverified**. Do not resubmit routinely or alter DNS/security settings absent demonstrated need; crawlability is not indexing.
- **Actual Cloudflare preview:** No `CLOUDFLARE_*`/`CF_*` environment variables were present and the Cloudflare connector lookup returned unsupported. That does not prove what account resources exist; no Cloudflare credentials were inspected or requested. No actual preview, service binding inspection or deploy was performed. Local namespace isolation is not Cloudflare qualification. An authorized operator must compare metadata for production versus preview D1, `LEGACY_CMS`, `CAMPUS_ASSETS`/`ASSETS`, other services/storage, secrets and analytics, ensure synthetic-only data and no production-write access, and independently test effective IPv4/IPv6, DNS, browser **and Worker-side** egress controls. A service stub, hostname, noindex, or server monkey-patch is not sufficient. No sensitive records or secret values need be exported.

#### Proposed field-level publication approval matrix

Approval applies to **each actual value in each locale**, not just field names. The current prototype is not an approved publication policy.

| Proposed field | Website use | Decision / condition before publication |
| --- | --- | --- |
| `schemaVersion`, `revision`, `psRevision`, `updatedAt` | Contract/version provenance | Approve public metadata and choose non-sensitive revision/timestamp semantics. |
| `locales.{en,fa,ps}.programs[].id` | Stable routes, selection and course attribution | Approve seven public IDs and backwards-compatible `online-individual-zoom` alias. |
| `programs[].title`, `summary`, `duration` | Catalog, admissions, course descriptions and SEO | Review each translation, curriculum, duration and accuracy; do not infer fees or schedule. |
| `programs[].highlights[]` | Course detail | Review each public instructional claim and avoid personal/staff data. |
| `faq.items[].q`, `faq.items[].a` | Public FAQ and structured data | Approve policy wording and translations, no private examples or unsupported claims. |
| EN/FA `stats.{graduates,graduatesLabel,toeflTakers,toeflLabel,universityAdmissions,universityLabel}` and PS `statistics[].{value,label}` | Homepage institutional statistics | Publish only with dated authoritative evidence and appropriate owner approval; otherwise resolve with compatible truthful replacement, not fabricated numbers. |
| `contact.{title,address,operatingHours,hours}` | Public footer/location | Confirm each value is institutional, public and current, and each language is accurate; do not expose personal contact details. |
| `timetable[].{timeEn,timeFa,open,popular}` | Homepage schedule | Approve current published class availability and translations; no private staff/student timetable. |
| `media`, other historic program/locale fields, other contacts and unknown keys | Legacy API/external consumers unknown | **Not included in draft-2.** Inventory consumers and classify fields and actual media values before choosing a versioned schema or migration; never copy unknown data automatically. |
| Auth, staff, drafts, students, finance and ERP fields | No legitimate public website need established | Exclude unconditionally; do not extract or use private values. |

#### Campaign and retention approval proposal

| Dimension | Proposed categories and handling | Reporting / retention decision |
| --- | --- | --- |
| Source | `website`, `facebook`, `instagram`, `google`, `other` | Unknown nonempty labels group under `other` in Worker analytics; unknown site query values are not copied into draft/session/language links. |
| Campaign | `organic_site`, `site_cta`, `qaws_1405_semester`, `other` | Unlisted legitimate campaigns lose individual reporting, but redirects and aggregate click counts remain. Review this list before coordinated release. |
| Course | `all`, `other` and the seven stable public course IDs | Unrecognized IDs group under `other`; fixed categories do not establish anonymity. |
| Retention | **Proposed:** retain new daily aggregates for 90 days, then delete only through a separately authorized, tested policy. | No automatic purge is implemented or authorized; existing D1 rows, provider logs and historical data remain unchanged. Determine access controls, retention law and historic-data handling privately. |
| Release | Separately qualify website and conversion Worker; inspect current deployed versions, exact bytes, isolated preview, rollback and privacy impact. | Worker-only rollout reduces new D1 arbitrary labels, but old site code can still propagate them in browser state/drafts; coordinated rollout is required for end-to-end effect. No WhatsApp message is automatically sent. |

#### One consolidated decision / operator action table

| Decision or evidence | Recommended option | Consequence / owner boundary |
| --- | --- | --- |
| Publication authority and content | Approve named authorized reviewers, schema/field matrix and independently checked public-only snapshot; pin a public verification key through reviewed configuration. | Until then, no CMS/SSR switch; no private records or keys in chat. |
| Legacy fields and assets | Privately inventory actual external consumers; retain or replace only paths they need, retire proven-obsolete paths, approve authentic institutional replacements and preserve rollback evidence. | Avoid indefinite recovery of genuinely obsolete files while protecting student tools and admin dependencies. |
| Analytics categories and retention | Approve fixed categories and a 90-day aggregate retention proposal after legal/operational review. | Unknown campaign breakdown is lost; no automatic or historical deletion without separate authorization. |
| Actual preview and release | Authorized operator provides sanitized isolation evidence and supports controlled exact-artifact/rollback qualification in Cloudflare. | Deployment hold stays until bindings, server/browser egress, complete artifacts and acceptance are independently verified; do not share credentials. |
