# AMS architecture

AMS is independent of the ERP. Financial and accounting data is not allowed in this application.

## Components

- **Interface:** `index.html`, `styles.css`, and `ams.js`; English, LTR, responsive, and suitable for mobile, tablet, and desktop.
- **Demo data:** `data.js`; local review fixtures from Timetable Manager v1.17.43. Legacy section labels are intentionally retained so compatibility can be tested.
- **API:** `functions/api/[[path]].js` on Cloudflare Pages Functions.
- **Database:** Cloudflare D1 with migrations `0001` through `0008`; the existing schema is preserved.
- **Authentication:** Cloudflare Access; verified email and active role are read from the `users` table.
- **Offline:** separate `localStorage` caches per authenticated email; a queue with `clientOpId` and payload hash.
- **PWA:** `sw.js` caches only static assets; API responses and user data are not cached.

## Attendance flow

1. The selected date is authoritative; changing the weekday also updates the date.
2. Status changes are stored locally and added to the queue.
3. Operations with `baseVersion` are submitted to `/api/sync`.
4. Successful `record`, `student`, or `teacher` responses remove the operation from the queue and update the cache.
5. If the server version changed, the user must explicitly choose **Load Server Version** or **Submit My Change**.

## Roles and scope

- `admin`: all operations.
- `academic`: class metadata, student transfers, leave, attendance, and rosters.
- `office`: class metadata, rosters, and attendance; student transfers and user management are not allowed.
- `attendance`: attendance and rosters.
- `teacher`: only their own sessions; roster and settings access is not allowed.
- `viewer`: read-only access.

## Data and audit

Attendance, profiles, timetable changes, class transfers, and user changes are recorded in `audit_log`. Session deletion and student deactivation are soft deletes so history is preserved. CSV exports escape formula injection.

Legacy Persian section values are normalized at the browser and API boundaries. Stored values are not rewritten by reads, filters, or exports; API and export representations use English labels, and new writes use English labels.

## Publication status

These documents describe the candidate, not a deployment. Before publication, confirm the actual production source, Pages project, D1 binding, backup, and owner approval.
