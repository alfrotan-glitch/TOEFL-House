# Pages edge

Canonical public origin: https://toeflhouse.com/. Public GET/HEAD aliases redirect to the official address. Internal service bindings and authenticated compatibility routes are not public marketing origins.

The Worker serves routing, SEO discovery, CMS compatibility and same-origin assets; the separate conversion Worker counts click intent. Candidate changes are not evidence of a live deployment.

Test: `node --test cloudflare/pages-edge/tests/*.test.mjs`.

Deployment and privacy requirements: [website operations](../site-v2/OPERATIONS.md) and [release hold](../../docs/RELEASE_HOLD_AND_PREVIEW.md). Preserve existing service bindings, authenticated workflows and verified rollback. Do not publish private CMS data.
