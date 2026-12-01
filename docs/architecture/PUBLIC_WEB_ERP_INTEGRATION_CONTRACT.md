# Public Website ↔ Independent Frappe / ERPNext Boundary Contract (`v1-frappe-draft`)

## 1. Authoritative Two-Project Separation

The TOEFL House operates two strictly independent software systems:

| Dimension | Project A — Public Website | Project B — Institutional ERP |
|---|---|---|
| **System Scope** | Public Trilingual Website (`https://toeflhouse.com/`) | Separate, Independent Institutional ERP |
| **Repository / Stack** | `alfrotan-glitch/TOEFL-House` (`cloudflare/pages-edge/`, `cloudflare/site-v2/`, JavaScript, Cloudflare Pages, Workers, D1 CMS) | **Frappe Framework / ERPNext** *(independent project outside the public website runtime — **NOT** the dormant historical Laravel/React/PostgreSQL files in this repository)* |
| **Runtime Coupling** | **None** (`erpRepositoryCoupling: "none"`) | **None** — operates on separate infrastructure and authentication |
| **Operational Database** | Read-only published marketing/editorial D1 (`CMS_DB`) + anonymous edge click counters (`EVENTS`) | Authoritative student, academic, enrollment, attendance, HR, and accounting DocTypes inside Frappe / ERPNext |
| **Live Private Data Exchange** | **Disabled** (`livePrivateExchangeEnabled: false`) | **Disabled** until owner-approved, security-validated versioned API rollout |

### Mandatory Non-Duplication Rules
1. **No Second ERP:** The public website must never implement student lifecycle management, class scheduling engines, fee ledgers, invoicing, attendance, grading, or transcript logic.
2. **No Shadow Student/Financial Database:** The public website must never introduce a second student, financial, academic, or administrative database in D1, KV, R2, or Workers.
3. **Dormant Historical Code Isolation:** Historical Laravel, PHP, Composer, React, and PostgreSQL files in `alfrotan-glitch/TOEFL-House` are **not** the institutional ERP and must remain untouched by public website releases.

---

## 2. Versioned Contract Surface (`cloudflare/site-v2/erp-boundary-contract.mjs`)

Future integration between **Project A (Cloudflare Public Website)** and **Project B (Frappe Framework / ERPNext)** is restricted to explicitly versioned, allowlisted JSON DTOs enforced by `cloudflare/site-v2/erp-boundary-contract.mjs`:

### 2.1 Direction A — Approved Public Course Catalog Projection (Read-Only)
- **Function:** `projectCatalogForPublicWeb(rawPrograms)`
- **Allowed Course IDs (`7`):** `general-english`, `academic-english`, `toefl-preparation`, `special-speaking`, `professional-writing`, `teacher-training`, `online-individual-zoom`
- **Allowed Public Fields Only:** `id`, `title`, `summary`, `duration`, `levels`, `schedule`, `recommendedFor`, `highlights` (max 6 items).
- **Fail-Closed Enforcement:** Any payload containing Frappe internal metadata (`doctype`, `docstatus`, `amended_from`, `naming_series`, `owner`), credentials (`api_key`, `api_secret`, `sid`, `token`, `password`), student PII (`student_id`, `student_applicant`, `tazkira`, `passport`, `guardian`, `mobile_no`, `email_id`), ERPNext accounting DocTypes (`payment_entry`, `sales_invoice`, `gl_entry`, `journal_entry`, `fee_schedule`, `salary_slip`), or academic records (`assessment_result`, `transcript`, `student_attendance`) throws immediately.

### 2.2 Direction B — Future Admissions Inquiry Intake (`v1-frappe-draft`, Currently Disabled)
- **Current Production Flow:** Client-side WhatsApp deep-link (`https://wa.me/93794357509`) with zero server-side PII storage.
- **Prepared Versioned Frappe Endpoint Path:** `POST /api/method/toefl_house.public_api.v1.create_admission_inquiry`
- **Stateless Validator:** `validatePublicAdmissionLeadDraft(input)`
  - Accepts **only** `program`, `format` (`campus` | `online`), `when` (`flexible` | `morning` | `afternoon`), `locale` (`en` | `fa` | `ps`), `utmSource`, and `utmCampaign`.
  - Rejects all unapproved or private fields (`UNAPPROVED_FIELD:*` / `FORBIDDEN_FIELD:*`).
  - Always returns `liveDispatchPermitted: false` while `ERP_INTEGRATION_STATUS.livePrivateExchangeEnabled === false`.

---

## 3. Prerequisites Before Enabling Live Frappe / ERPNext API Exchange

Private API exchange must remain `false` until all of the following are independently approved and verified:
1. Dedicated, least-privilege Frappe service account (`api_key` / `api_secret` stored exclusively as encrypted Cloudflare Worker secrets, never in Git or client JavaScript) scoped solely to the whitelisted `v1` method.
2. Mutual TLS / Cloudflare Turnstile + edge rate-limiting + `Idempotency-Key` header enforcement.
3. Explicit written privacy notice and student consent before collecting any personal contact field on the website.
4. Staging end-to-end security review signed off by the repository owner.
