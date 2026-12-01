/**
 * Public Web <-> Institutional ERP Boundary Contract (Versioned Draft v1).
 *
 * Authoritative System Separation:
 * - Project A (Public Website): `alfrotan-glitch/TOEFL-House` (`https://toeflhouse.com/`),
 *   running on Cloudflare Pages, Workers, JavaScript, D1 CMS, and public static assets.
 * - Project B (Institutional ERP): Separate, independent Frappe Framework / ERPNext system
 *   maintained outside the public website runtime (NOT the dormant historical PHP/Laravel
 *   files present in this repository).
 *
 * Security & Governance Invariants:
 * 1. `livePrivateExchangeEnabled` MUST remain `false` until an explicit, owner-approved,
 *    security-audited Frappe / ERPNext versioned API endpoint is authorized.
 * 2. The public website MUST NOT create a second ERP, replicate ERP business logic, or
 *    introduce any student, financial, academic, or administrative database.
 * 3. Private student, guardian, staff, attendance, assessment, transcript, accounting,
 *    or Frappe DocType internal fields are unconditionally rejected at the boundary.
 */

export const ERP_INTEGRATION_STATUS = Object.freeze({
  version: "v1-frappe-draft",
  publicWebsiteSystem: "Project A — The TOEFL House Public Website (Cloudflare Pages / Workers / D1 CMS)",
  institutionalErpSystem: "Project B — Independent Institutional ERP (Frappe Framework / ERPNext)",
  erpRepositoryCoupling: "none",
  persistenceInPublicWebsite: "forbidden",
  livePrivateExchangeEnabled: false,
  approvedFrappeEndpointPath: "/api/method/toefl_house.public_api.v1.create_admission_inquiry",
  publicCatalogSource: "Unapproved; synthetic fixture projection only — private CMS is not a classified public source",
  admissionsTransport: "Client-side WhatsApp deep-link (`https://wa.me/93794357509`) — zero server-side PII storage"
});

export const ALLOWED_PUBLIC_COURSE_IDS = Object.freeze([
  "general-english",
  "academic-english",
  "toefl-preparation",
  "special-speaking",
  "professional-writing",
  "teacher-training",
  "online-individual-zoom"
]);

export const ALLOWED_PUBLIC_FORMATS = Object.freeze(["campus", "online"]);
export const ALLOWED_PUBLIC_TIMES = Object.freeze(["flexible", "morning", "afternoon"]);
export const ALLOWED_PUBLIC_LOCALES = Object.freeze(["en", "fa", "ps"]);

export const FORBIDDEN_PRIVATE_ERP_KEYS = Object.freeze([
  // Frappe / ERPNext internal & authentication keys
  "doctype",
  "docstatus",
  "amended_from",
  "naming_series",
  "owner",
  "modified_by",
  "idx",
  "api_key",
  "api_secret",
  "sid",
  "Authorization",
  "token",
  "secret",
  "password",
  "session",
  "cookie",
  // Student / guardian / identity PII
  "student_id",
  "student",
  "student_applicant",
  "national_id",
  "tazkira",
  "passport",
  "date_of_birth",
  "dob",
  "phone",
  "mobile_no",
  "email",
  "email_id",
  "guardian",
  "address",
  // Financial / ERPNext accounting DocTypes & ledgers
  "ledger",
  "gl_entry",
  "journal_entry",
  "payment_entry",
  "sales_invoice",
  "fee_schedule",
  "fee_structure",
  "fees",
  "invoice_id",
  "balance",
  "discount",
  "scholarship_grant",
  // Academic / HR / internal operations
  "grade",
  "score",
  "assessment_result",
  "transcript",
  "certificate_serial",
  "attendance",
  "student_attendance",
  "teacher_id",
  "instructor",
  "employee",
  "salary",
  "salary_slip",
  "payroll",
  "internal_notes"
]);

const FORBIDDEN_SET = new Set(FORBIDDEN_PRIVATE_ERP_KEYS.map((k) => k.toLowerCase()));

function hasForbiddenKeyDeep(value, depth = 0) {
  if (depth > 8 || !value || typeof value !== "object") return null;
  if (Array.isArray(value)) {
    for (const item of value) {
      const hit = hasForbiddenKeyDeep(item, depth + 1);
      if (hit) return hit;
    }
    return null;
  }
  for (const key of Object.keys(value)) {
    if (FORBIDDEN_SET.has(key.toLowerCase())) return key;
    const nested = hasForbiddenKeyDeep(value[key], depth + 1);
    if (nested) return nested;
  }
  return null;
}

function cleanText(value, maxLen) {
  if (typeof value !== "string") return "";
  const trimmed = value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  return trimmed.slice(0, maxLen);
}

/**
 * Synthetic-fixture transformation for the draft catalog shape only. Filtering
 * names or truncating strings cannot establish whether a value is public, and
 * the denylist traversal is not a privacy boundary. Do not apply this helper to
 * private CMS or ERP records, or connect it to a public service. Independent
 * value classification, consumer review and a separate publication mechanism
 * are required before any real integration.
 */
export function projectCatalogForPublicWeb(rawPrograms) {
  if (!Array.isArray(rawPrograms)) {
    throw new TypeError("Public catalog input must be an array of program descriptors");
  }
  const forbidden = hasForbiddenKeyDeep(rawPrograms);
  if (forbidden) {
    throw new Error(`Security boundary violation: forbidden ERP field "${forbidden}" rejected`);
  }
  const output = [];
  for (const item of rawPrograms) {
    if (!item || typeof item !== "object") continue;
    const id = cleanText(item.id, 64);
    if (!ALLOWED_PUBLIC_COURSE_IDS.includes(id)) continue;
    output.push(
      Object.freeze({
        id,
        title: cleanText(item.title, 140),
        summary: cleanText(item.summary, 420),
        duration: cleanText(item.duration, 120),
        levels: cleanText(item.levels, 240),
        schedule: cleanText(item.schedule, 280),
        recommendedFor: cleanText(item.recommendedFor || item.recommended, 320),
        highlights: Object.freeze(
          Array.isArray(item.highlights)
            ? item.highlights.slice(0, 6).map((h) => cleanText(h, 190)).filter(Boolean)
            : []
        )
      })
    );
  }
  return Object.freeze(output);
}

/**
 * Stateless validator for an anonymous public enquiry draft prepared for future
 * versioned Frappe / ERPNext Lead/Student Applicant intake (`v1-frappe-draft`).
 * Does NOT persist data or perform network I/O (`livePrivateExchangeEnabled === false`).
 */
export function validatePublicAdmissionLeadDraft(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, error: "INVALID_PAYLOAD" };
  }
  const forbidden = hasForbiddenKeyDeep(input);
  if (forbidden) {
    return { ok: false, error: `FORBIDDEN_FIELD:${forbidden}` };
  }
  const allowedTopKeys = new Set(["program", "format", "when", "locale", "utmSource", "utmCampaign"]);
  for (const key of Object.keys(input)) {
    if (!allowedTopKeys.has(key)) {
      return { ok: false, error: `UNAPPROVED_FIELD:${key}` };
    }
  }
  const program = cleanText(input.program, 64);
  const format = cleanText(input.format || "campus", 16);
  const when = cleanText(input.when || "flexible", 16);
  const locale = cleanText(input.locale || "en", 8);
  if (!ALLOWED_PUBLIC_COURSE_IDS.includes(program)) return { ok: false, error: "INVALID_PROGRAM" };
  if (!ALLOWED_PUBLIC_FORMATS.includes(format)) return { ok: false, error: "INVALID_FORMAT" };
  if (!ALLOWED_PUBLIC_TIMES.includes(when)) return { ok: false, error: "INVALID_TIME" };
  if (!ALLOWED_PUBLIC_LOCALES.includes(locale)) return { ok: false, error: "INVALID_LOCALE" };
  const normalizedFormat = program === "online-individual-zoom" ? "online" : format;
  const safeSlug = (v, max) =>
    typeof v === "string" && v.length <= max && /^[a-z0-9][a-z0-9_-]*$/.test(v) ? v : "";
  return {
    ok: true,
    liveDispatchPermitted: ERP_INTEGRATION_STATUS.livePrivateExchangeEnabled,
    contractVersion: ERP_INTEGRATION_STATUS.version,
    targetSystem: ERP_INTEGRATION_STATUS.institutionalErpSystem,
    dto: Object.freeze({
      program,
      format: normalizedFormat,
      when,
      locale,
      utmSource: safeSlug(input.utmSource, 32),
      utmCampaign: safeSlug(input.utmCampaign, 48)
    })
  };
}
