# TOEFL House AMS

An English, left-to-right staff workspace for classes, timetables, teacher attendance, student rosters, reports, and backup.

> **Status:** Merged candidate on `feat/ams-staff-app` (PR #180): Arena English/LTR UI + scoped sync receipts combined with live v5 security (Access JWT verification, hostname allowlist, CSRF origin check, viewer-PII gates, session eligibility, formed-only Kabul dashboard). Not yet deployed over `staff.toeflhouse.com`; production still runs v5 until the owner approves deployment and migration `0009` is applied to D1.

## Daily workflows

- **Dashboard:** session counts, attendance completion, and items needing review.
- **Teacher Attendance:** present, late, absent, and excused states, actual times, substitutes, and notes.
- **Date controls:** Today, Previous Day, and Next Day shortcuts; Unmarked Only filtering; synchronized date and weekday controls.
- **Students:** class rosters, session attendance, text/CSV roster import, and monthly reports.
- **Teachers:** profiles, weekly workload, and leave records.
- **Reports and backup:** daily and monthly reports, print/PDF, CSV export, and JSON backup.
- **Offline queue:** stable operation IDs, version checks, and explicit conflict resolution.
- **Interface:** responsive English/LTR shell with keyboard-friendly navigation, touch-friendly controls, reduced-motion support, and forced-colors accessibility.

## Roles

| Role | Access |
| --- | --- |
| Administrator | All operations, users, timetable, and teacher profiles |
| Academic Coordinator | Class metadata, student transfers, leave, attendance, and rosters |
| Office Coordinator | Class metadata and student rosters/attendance |
| Attendance Coordinator | Teacher and student attendance and rosters |
| Teacher | Only their own sessions and attendance |
| Viewer | Read-only access |

Permissions are also enforced by the API. Hiding a button in the browser is not a security control.

## English and legacy data

The interface, dates, numbers, PWA metadata, and navigation use English and LTR. Existing D1 rows may contain the legacy Persian section labels. The browser and API present those values as **Boys** and **Girls**, and normalize them on new writes. Reading or filtering legacy rows does not rewrite D1; no migration or destructive data rewrite is required for this conversion.

## Local review

```bash
cd cloudflare/ams
npm install
npm test
npm run icons
```

For a fixture-only review, serve the static files with a local static server and open `?demo=1`. Arena `*.e2b.app` previews open the same local demo automatically; `staff.toeflhouse.com` remains authenticated and has the demo disabled.

For a reproducible local Pages + D1 review, use the same local persistence directory for migrations and the Pages server:

```bash
cp .dev.vars.example .dev.vars
npm run db:migrate:local -- --persist-to .wrangler/state
npm run dev -- --ip 0.0.0.0 --port 8792 --persist-to .wrangler/state
```

Open the local URL printed by Wrangler with `?demo=0` to explicitly disable automatic demo mode and use the development identity from `.dev.vars` (`owner@example.com` in the example). Change that file and the bootstrap email together if a different local administrator is needed. `.dev.vars` and `.wrangler/` are ignored and must never be deployed. Do not add `--d1 DB` to `npm run dev`: Pages reads the `DB` binding and `database_id` from `wrangler.toml`, while the CLI shorthand can create a separate empty local database. Demo operations remain in local storage and are never submitted to the server.

## Storage and security

- Demo data is stored only in `localStorage` on the current device and is not used for production.
- Offline caches are separated by authenticated user, and another user's queue is not uploaded.
- Cloudflare Access verifies identity; development authentication fails closed in production.
- The service worker caches only static assets and never caches `/api/` responses.
- No financial or ERP data is stored in this AMS.

## Tests

`npm test` runs API tests against in-memory SQLite, jsdom scenarios for attendance, synchronization, roles, conflicts, English/LTR rendering, accessibility, and legacy section compatibility, plus a service-worker harness for offline caching and API bypass. The current local candidate passes **27/27 tests** (10 API, 6 hardening, 9 UI, 2 PWA), and `npm audit --audit-level=high` reports **0 vulnerabilities**.

Real Chromium validation also passed for all desktop views, mobile menu/focus handling, exact 390px mobile and 1440px desktop widths without document overflow, and **0 axe WCAG violation types** in the desktop dashboard, desktop attendance, and mobile attendance scans. The 1280px authenticated dashboard check kept class codes on one line and all table/status columns visible without document overflow. The service worker cache `toefl-ams-static-v7` contained 8 static assets, offline navigation passed, and API requests bypassed the cache.

A fresh local D1 state passed all **9 migrations**. Authenticated browser validation passed for `/api/me`, 366 timetable sessions, offline attendance queuing and reconnect sync, duplicate-operation idempotency, version-conflict reporting, and viewer write denial (403). These are local validation results only; authenticated production verification remains a publication prerequisite. DOM/VM checks do not replace those production checks.
