# Conversion click service — source and privacy notes

This directory contains the **candidate source** for the separate conversion Worker. Repository contents are not evidence of the revision currently deployed at `https://toefl-house-conversions.alfrotan2.workers.dev`. The website's canonical origin is `https://toeflhouse.com/`; see `docs/RELEASE_HOLD_AND_PREVIEW.md` and the canonical tracker before any deployment.

| Route | Event | Destination |
| --- | --- | --- |
| `/wa` | WhatsApp click | Official admissions WhatsApp |
| `/call` | Telephone click | Official `tel:` link |
| `/apply` | Admissions click | Canonical admissions page |
| `/e` | In-page click, exact allowed origins | 204 on successful record |
| `/health` | No event | JSON status |

Counts reflect clicks, **not** sent messages, calls connected or enrollments. Redirect routes accept `s`, `c`, `p`; `/e` accepts `source`, `campaign`, `course`. The candidate uses fixed categories in `attribution-policy.mjs`, independently enforced at the conversion Worker even for old clients. Missing values use defaults; unknown non-empty values are grouped as `other`. The site does not copy unknown attribution into its session storage, language links or WhatsApp drafts. Existing public campaign `qaws_1405_semester`, common sources and all seven current course IDs remain distinct. This is a conservative technical starting set, **not evidence of owner/privacy approval**. Add categories only after appropriate review; unlisted legitimate campaigns lose individual attribution until then. Old marketing URLs still redirect and count, but their unknown dimensions group as `other`.

Syntax validation cannot prove anonymity. Fixed categories reduce arbitrary-value propagation; they do not make the whole service anonymous, classify past data, prevent identifiers in original URL/history/provider access logs, or address indirect identifiability, retention and access controls. Historic D1 rows and existing logs are not changed by this patch. Do not inspect, export or delete production records without an authorized privacy and retention plan. The website and this separately deployed Worker both need reviewed, coordinated release: updating one alone is not end-to-end protection. The table `conversion_clicks` is in the separate `toefl-house-conversions` D1 database, not the website CMS database.

Node 20+: `node --test cloudflare/analytics/tests/*.test.mjs`. The Worker config is `wrangler.jsonc`; no deployment is authorized by passing tests. No production binding or data should be used during testing. Rollback and operational impact require review before release.
