# Publication checklist

> **Status:** Local candidate validation only. Automated tests, real-browser responsive/offline checks, fresh local D1 migrations, and authenticated local API/sync checks have passed. No merge, deployment, DNS change, remote D1 write, or authenticated production test has been performed; production verification remains pending.

## Confirm before any action

- Confirm the actual source for `staff.toeflhouse.com` and the authorized staff artifact.
- Identify the Cloudflare Pages project and exact D1 binding.
- Back up the current D1 database and confirm which migrations target that database.
- Obtain explicit owner approval for merge, deployment, and DNS changes.

## If the owner authorizes publication

1. Complete `wrangler.toml` with the real `database_id` and `BOOTSTRAP_ADMIN_EMAIL`; do not deploy placeholders.
2. Ensure `ALLOW_DEV_AUTH` is not enabled in production.
3. Review migrations `0001`–`0008` in the target environment after backup. Do not copy CMS sample data.
4. Run `npm run icons` to generate PNG files from `.b64`, then run the complete `npm test` suite and inspect the artifact.
5. Only after renewed confirmation, submit deployment from the authorized owner path. A code merge alone does not publish a direct upload.
6. Enable Cloudflare Access for application staff and allow only authorized emails.

## Security notes

- The API returns `401` without valid Access identity in production.
- The service worker does not cache API responses.
- Demo operations and another user's queue are not submitted to the server.
- Back up JSON/D1 before changing the timetable or applying a migration.
- The English/LTR conversion does not require a D1 rewrite; legacy section values are normalized at the application boundaries.
