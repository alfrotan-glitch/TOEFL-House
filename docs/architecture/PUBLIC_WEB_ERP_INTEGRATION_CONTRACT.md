# Public Website <-> Institutional ERP Integration Boundary Contract

**Contract Version:** `1.0.0`
**Executable Reference Implementation:** `cloudflare/site-v2/erp-boundary-contract.mjs`
**Automated Verification:** `cloudflare/site-v2/tests/world-class-transformation.test.mjs`
**Live Private Data Exchange Status:** **`DISABLED` (`mode: "boundary-contract-only"`)**

---

## 1. Architectural Separation Principle

The TOEFL House operates two strictly isolated runtime planes:

1. **Public Edge Plane (`https://toeflhouse.com`):** Stateless Cloudflare Pages Worker serving trilingual SSR HTML (`en`, `fa-AF`, `ps-AF`), public curriculum guides, and a client-only WhatsApp admissions draft builder. Collects **zero** student PII on the server.
2. **Institutional ERP Plane (`app/`, `database/`, `routes/`):** Private Laravel 12 + PostgreSQL 16 modular monolith governing Identity (`Identity`), Admissions/Registration, Academic Delivery (`Academic`), Teacher Operations, Finance/General Ledger (`Finance`), HR, Executive Reporting, and Audit logs (`docs/adr/`).

**Hard Rule:** Public website Workers must **never** receive direct PostgreSQL credentials, ERP staff session cookies, student records, guardian contacts, grades, attendance facts, payroll records, or general-ledger entries.

---

## 2. Allowed Future Boundary Flows (Contract-Only)

When institutional leadership explicitly authorizes controlled synchronization in a future release, communication is restricted to **two narrow, schema-validated DTOs** enforced by `cloudflare/site-v2/erp-boundary-contract.mjs`:

### Flow A: ERP -> Public Website (Read-Only Public Catalog Snapshot)
- **Direction:** One-way export from ERP `Academic` public offering read-model -> signed static JSON snapshot -> Cloudflare D1 `CMS_DB`.
- **Validator:** `projectPublicCatalogFromErp(erpPayload)`
- **Allowlisted Fields Only:**
  - `offerings[]`: `{ id, durationCode, intakeOpen, deliveryModes }` where `id` is one of the 7 canonical public program slugs.
  - `timetable[]`: `{ id, timeEn, timeFa, open, popular }` where `id` matches `^shift-[1-9]\d?$`.
- **Fail-Closed Denylist Guard:** Any appearance—at any object nesting depth—of private ERP keys (`student_id`, `person_id`, `national_id`, `tazkira`, `passport`, `phone`, `email`, `password_hash`, `totp_secret`, `journal_entries`, `ledger`, `obligations`, `payments`, `payroll`, `salary`, `attendance`, `assessment_attempt`, `transcript`, `audit_events`, `staff_users`, etc.) immediately throws `BoundaryIsolationError` (`ERP_PRIVATE_FIELD_REJECTED`) and aborts projection.

### Flow B: Public Website -> Admissions Triage (Stateless Intent Handoff)
- **Direction:** Optional future opt-in admissions intent counter/handoff (`validatePublicLeadHandoffPayload(input)`).
- **Allowlisted Enumerations Only:**
  - `locale`: `"en" | "fa" | "ps"`
  - `program`: allowlisted 7 program IDs (`online-individual-zoom` automatically normalizes `format` to `"online"`)
  - `format`: `"campus" | "online" | "flexible"`
  - `preferredShift`: `"flexible" | "morning" | "afternoon" | "evening" | "online"`
  - `utmSource`, `utmCampaign`: `^[a-zA-Z0-9_-]{1,64}$`
- **Zero PII Guarantee:** Free-text fields, names, phone numbers, email addresses, and raw WhatsApp message bodies are **rejected** at the boundary validator.

---

## 3. Mandatory Security Pre-Conditions Before Enabling Live Exchange

`ERP_INTEGRATION_STATUS.livePrivateExchangeEnabled` must remain `false` until all five gates below are signed off:

1. **Dedicated Asymmetric Signing / mTLS:** Cloudflare Worker <-> ERP webhook endpoint authenticated via Cloudflare Access Service Token + mTLS client certificate + HMAC-SHA256 timestamped request signature (`<= 300s` replay window).
2. **Separate Read-Only ERP Endpoint:** ERP exposes a dedicated `/api/public-projection/catalog` controller reading strictly from published `Academic` offerings without joining `persons`, `students`, or `finance_*` tables.
3. **Rate Limiting & WAF:** Cloudflare WAF rate limit (`<= 10 req/min` per IP) on any intake route, with fail-closed fallback to the client-side `https://wa.me/93794357509` link.
4. **Penetration & Leak Regression Gate:** `world-class-transformation.test.mjs` and ERP `BoundaryIsolation` PHPUnit tests pass 100% in CI.
5. **Written Owner Authorization:** Explicit written sign-off recorded in `docs/adr/`.
