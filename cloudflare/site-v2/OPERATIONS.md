# Website operations

Official website: **https://toeflhouse.com/**. Cloudflare Pages project: `toeflhouse`. Source: `cloudflare/site-v2`, `cloudflare/pages-edge`, `cloudflare/analytics`. ERP is separate.

## Development
- `node cloudflare/site-v2/build.mjs`
- `node --test cloudflare/pages-edge/tests/*.test.mjs cloudflare/analytics/tests/*.test.mjs`
- Run the offline site tests and synthetic preview as described in [release hold](../../docs/RELEASE_HOLD_AND_PREVIEW.md).
- Public pages, canonical links, sitemap, hreflang and marketing URLs use the official domain only. Compatibility redirects preserve existing links; internal provider endpoints are not public addresses.

## Release
Direct Upload; merging code does not deploy. Do not publish while the [release hold](../../docs/RELEASE_HOLD_AND_PREVIEW.md) remains. Verify the complete exact artifact, isolated preview, rollback and live acceptance. Preserve the production CMS and existing authenticated workflows. Do not publish private records or enter real information in synthetic preview.

Current progress: [release status](../../docs/WORLD_CLASS_COMPLETION_TRACKER.md). Aggregate conversion clicks are not registrations, messages sent or answered calls.
