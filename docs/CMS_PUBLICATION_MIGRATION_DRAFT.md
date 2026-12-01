# CMS public-content migration — draft and release hold

## Status

**Not approved, not wired to production, and not a privacy fix.** The current `/api/content` reads published rows from `CMS_DB` and copies unknown nested fields apart from a short denylist. Selecting published rows does not establish that every field or value is public. The website's server-rendered pages also read `CMS_DB` directly, so an API-only change would not resolve every publication path. Do not connect private CMS or ERP data to a new public projection on the basis of a schema check alone. Existing behavior and consumers must not be silently broken.

## Known repository consumers (not an exhaustive external inventory)

| Consumer | Observed dependency |
| --- | --- |
| `cloudflare/site-v2/production-full-acceptance.mjs`, `general-english-live-acceptance.mjs`, `final-production-navigation.mjs` | Read `/api/content`, require HTTP 200 and `cmsStatus: "connected"`; some tests inspect catalog content. |
| `cloudflare/pages-edge/production-acceptance.mjs`, `preview-parity.mjs`, `cloudflare/cms-readiness/public-auth-readonly.mjs` and `legacy-dependency.mjs` | Read or probe the existing endpoint as part of operational checks. |
| `cloudflare/site-v2/tests/landing.test.mjs` and recovery preview tests | Assert fixture or historical response behavior; those assertions do not establish privacy or live consumer parity. |
| `cloudflare/cms-readiness/public-content-snapshot.mjs` | Archive operation is deliberately disabled pending classification; **do not re-enable or upload old archives**. |
| External clients, integrations and historic consumers | **Unknown.** Repository search cannot enumerate them. A private, independently reviewed compatibility audit is required. |

## Preparation aid: in-memory shape comparison

`cloudflare/cms-readiness/compare-json-shapes.mjs` is a **standalone offline development aid**; it is not included in the Worker, does not read files or services, and is not a publication API. It accepts two JSON strings and returns only counts of paths added, removed, or with changed sets of JSON types. It intentionally omits field names, paths, values, hashes and parser messages. It applies byte, node, depth, path and array-length limits and returns a generic reason when comparison is impossible. Invalid and excessive inputs fail without returning partial results.

For synthetic fixtures only, for example:

```bash
node --input-type=module -e 'import {compareJsonShapes} from "./cloudflare/cms-readiness/compare-json-shapes.mjs"; console.log(compareJsonShapes("{\"items\":[{\"name\":\"fixture\"}]}", "{\"items\":[{\"name\":\"fixture\",\"extra\":true}]}"))'
```

A zero count is **not** evidence of equivalent values, complete records, safe publication, compatible clients or authorization. Array items are merged into a union of paths and types; this can hide missing fields in individual items, ordering, cardinality, duplicates, or changed relationships. JSON is interpreted using JavaScript `JSON.parse` (including duplicate-key behavior); semantics, text, links, file bytes, field authority and privacy classifications are not checked. Aggregate counts can themselves be sensitive. If an authorized operator considers private data, use only an appropriately isolated and access-restricted environment, never put inputs or outputs in chat, logs, GitHub artifacts, browser previews or this repository without independent privacy review; the function cannot guarantee memory erasure.

## Requirements for a future migration

1. Independently classify **both fields and actual values**, including media, contact details, schedules, embedded links and multilingual content. Decide publication authority and retention policy; validate current production records privately without exporting them into this repository.
2. Enumerate consumers and their required response contracts. Define a separately versioned, explicitly curated public snapshot and approval workflow with strict schema, ownership, bounded inputs and an independent publication store. Unknown content must fail closed rather than silently disappear, while the existing API remains unchanged until compatibility is verified.
3. Design reviewed backfill and reconciliation that cannot write to production CMS accidentally. Prove isolation of all preview databases, services, storage, credentials and outgoing traffic; synthetic fixtures are not evidence of that isolation.
4. Test independently with safe fixtures: unknown fields, malformed values, missing locales, mixed arrays, size/depth limits, failure and rollback, consumer compatibility, accessibility and multilingual behavior. Separately review real values and legal/privacy authorization. Pin and independently verify the candidate bytes and rollback package.
5. Stage a versioned migration with monitoring and an explicit rollback plan; preserve the historical contract until consumers have migrated. Do not deploy, export private payloads or mutate CMS records as part of shape comparison.

## Executable synthetic draft contract (not approved for publication)

`draft-public-projection.mjs` is an offline Node-only prototype; it is not imported into the website Worker, does not read D1, and does not change `/api/content`. It accepts only a curated JSON snapshot in the exact `JSON.stringify` representation with `schemaVersion: "toefl-public-content-draft-1"`, nonnegative safe integer `revision`/`psRevision`, canonical UTC millisecond `updatedAt`, and exactly `en`, `fa`, `ps` locales. Each locale requires exactly seven distinct known program IDs and bounded plain-text `title`, `summary`, `duration`, optionally up to six `highlights`; optional FAQ has bounded `q`/`a` items. Optional EN/FA statistics have six explicit fields; optional Pashto statistics has exactly three `{value,label}` entries. Unknown keys at every accepted level, malformed data, duplicated/missing programs, noncanonical JSON, excessive content and unexpected schema versions fail closed without echoing input. Text bounds and character checks do **not** establish public status or academic truth.

A verifier callback receives only schema version and exact snapshot SHA-256 and must return strict `true`; absence, rejection, error or a stale digest fails closed. **This is an interface for a future trusted verifier, not a working authentication or approval system.** A caller who supplies `() => true` can authorize any schema-conforming synthetic content. Do not use this module to authorize publication until an independently reviewed authenticated authority, access control, review/revocation workflow and exact-byte binding exist. The callback tests are synthetic; no approval is asserted. The proposed version omits media, timetable, contact and numerous historical fields; it is intentionally **not compatible with the full legacy response**, regardless of representative synthetic comparisons. The current SSR also reads CMS directly, including timetable, program highlights, FAQ and statistics; merely replacing `/api/content` does not close that publication path. External consumers remain unknown.

Synthetic tests compare 27 rendered homepage/admissions/course responses and the legacy API fixture before/after mapping this proposed curated shape back into mock CMS, and cover nested unknown fields, invalid inputs and approval failures. This is only a bounded compatibility experiment; it does not test historical data, media, timetable, unaudited consumers or privacy of values. No synthetic test authorizes real values.

Migration remains staged and reversible only after: (1) a private authorized inventory of actual consumers, fields **and values** including media/schedules, with named accountable approvers and no private export; (2) independently reviewed versioned schema and authenticated approval of immutable snapshot digest, plus isolated public-only storage; (3) compatibility fixtures representing every approved required field, explicit reconciliation with no silent truncation, and side-by-side synthetic then independently isolated verification of both SSR and API; (4) a controlled cutover and monitoring, with an independently verified last-approved public snapshot and application artifact as rollback, tested without real data first. Reverting blindly to the existing denylist would reintroduce the privacy risk and is not a safe privacy rollback. Preserve CMS editor/auth and existing database unchanged until separately authorized.
