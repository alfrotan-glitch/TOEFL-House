/* Phase 14 — Public Website <-> Institutional ERP Boundary Contract (v1.0.0)
 * Enforces strict least-privilege isolation between the public marketing/educational
 * edge (https://toeflhouse.com) and the private Laravel 12 institutional ERP.
 * Live private data exchange remains DISABLED by default until explicit security sign-off.
 */

export const ERP_INTEGRATION_STATUS = Object.freeze({
 contractVersion: "1.0.0",
 livePrivateExchangeEnabled: false,
 mode: "boundary-contract-only",
 publicWebsiteOrigin: "https://toeflhouse.com",
 isolationPolicy: "zero-pii-on-public-edge"
});

const FORBIDDEN_ERP_KEYS = new Set([
 "student_id",
 "person_id",
 "applicant_id",
 "employee_id",
 "teacher_id",
 "guardian_id",
 "national_id",
 "tazkira",
 "passport",
 "date_of_birth",
 "phone",
 "telephone_private",
 "email",
 "address_private",
 "password",
 "password_hash",
 "password_salt",
 "totp_secret",
 "session_token",
 "token_hash",
 "api_key",
 "journal_entry",
 "journal_entries",
 "ledger",
 "general_ledger",
 "obligation",
 "obligations",
 "payment",
 "payments",
 "cash_drawer",
 "payroll",
 "salary",
 "expense",
 "expenses",
 "scholarship_award",
 "attendance",
 "gradesheet",
 "assessment_attempt",
 "transcript",
 "audit_events",
 "staff_users"
]);

const ALLOWED_PROGRAM_IDS = new Set([
 "general-english",
 "academic-english",
 "toefl-preparation",
 "special-speaking",
 "professional-writing",
 "teacher-training",
 "online-individual-zoom"
]);

const ALLOWED_FORMATS = new Set(["campus", "online", "flexible"]);
const ALLOWED_SHIFTS = new Set(["flexible", "morning", "afternoon", "evening", "online"]);
const ALLOWED_LOCALES = new Set(["en", "fa", "ps"]);

export class BoundaryIsolationError extends Error {
 constructor(message, code = "ERP_BOUNDARY_VIOLATION") {
  super(message);
  this.name = "BoundaryIsolationError";
  this.code = code;
 }
}

function assertNoForbiddenKeys(value, path = "root", depth = 0) {
 if (depth > 12) throw new BoundaryIsolationError("Payload nesting exceeds boundary limit", "ERP_DEPTH_EXCEEDED");
 if (!value || typeof value !== "object") return;
 if (Array.isArray(value)) {
  for (let i = 0; i < value.length; i++) assertNoForbiddenKeys(value[i], `${path}[${i}]`, depth + 1);
  return;
 }
 for (const [key, child] of Object.entries(value)) {
  const normalized = key.trim().toLowerCase();
  if (FORBIDDEN_ERP_KEYS.has(normalized)) {
   throw new BoundaryIsolationError(`Forbidden private ERP field "${key}" rejected at ${path}.${key}`, "ERP_PRIVATE_FIELD_REJECTED");
  }
  assertNoForbiddenKeys(child, `${path}.${key}`, depth + 1);
 }
}

function cleanPublicString(value, maxLength = 240) {
 if (typeof value !== "string") return "";
 const cleaned = value.replace(/[\u0000-\u001F\u007F<>]/g, "").trim();
 return cleaned.slice(0, maxLength);
}

/**
 * Projects a read-only public offering/timetable snapshot from ERP into a safe public DTO.
 * Rejects any payload containing student, staff, financial, attendance, or credential fields.
 */
export function projectPublicCatalogFromErp(erpPayload) {
 if (!erpPayload || typeof erpPayload !== "object" || Array.isArray(erpPayload)) {
  throw new BoundaryIsolationError("ERP catalog projection expects a plain object", "ERP_INVALID_ROOT");
 }
 assertNoForbiddenKeys(erpPayload);
 const offerings = Array.isArray(erpPayload.offerings) ? erpPayload.offerings : [];
 const shifts = Array.isArray(erpPayload.timetable) ? erpPayload.timetable : [];
 const safeOfferings = [];
 for (const item of offerings.slice(0, 20)) {
  if (!item || typeof item !== "object") continue;
  const id = cleanPublicString(item.id, 48);
  if (!ALLOWED_PROGRAM_IDS.has(id)) continue;
  safeOfferings.push({
   id,
   durationCode: cleanPublicString(item.durationCode, 16),
   intakeOpen: Boolean(item.intakeOpen),
   deliveryModes: Array.isArray(item.deliveryModes)
    ? item.deliveryModes.filter(m => m === "campus" || m === "online")
    : ["campus"]
  });
 }
 const safeTimetable = [];
 for (const row of shifts.slice(0, 12)) {
  if (!row || typeof row !== "object") continue;
  const id = cleanPublicString(row.id, 24);
  if (!/^shift-[1-9]\d?$/.test(id)) continue;
  safeTimetable.push({
   id,
   timeEn: cleanPublicString(row.timeEn, 120),
   timeFa: cleanPublicString(row.timeFa, 120),
   open: Boolean(row.open),
   popular: Boolean(row.popular)
  });
 }
 return Object.freeze({
  contractVersion: ERP_INTEGRATION_STATUS.contractVersion,
  offerings: Object.freeze(safeOfferings),
  timetable: Object.freeze(safeTimetable)
 });
}

/**
 * Validates a stateless public admissions intent handoff payload (enum-only, zero PII).
 * Does NOT transmit to ERP while ERP_INTEGRATION_STATUS.livePrivateExchangeEnabled is false.
 */
export function validatePublicLeadHandoffPayload(input) {
 if (!input || typeof input !== "object" || Array.isArray(input)) {
  throw new BoundaryIsolationError("Invalid handoff payload", "HANDOFF_INVALID_OBJECT");
 }
 assertNoForbiddenKeys(input);
 const locale = cleanPublicString(input.locale, 8);
 const program = cleanPublicString(input.program, 48);
 const format = cleanPublicString(input.format, 16);
 const preferredShift = cleanPublicString(input.preferredShift || "flexible", 16);
 const utmSource = cleanPublicString(input.utmSource || "", 64);
 const utmCampaign = cleanPublicString(input.utmCampaign || "", 64);

 if (!ALLOWED_LOCALES.has(locale)) throw new BoundaryIsolationError("Unsupported locale", "HANDOFF_INVALID_LOCALE");
 if (!ALLOWED_PROGRAM_IDS.has(program)) throw new BoundaryIsolationError("Unsupported program", "HANDOFF_INVALID_PROGRAM");
 if (!ALLOWED_FORMATS.has(format)) throw new BoundaryIsolationError("Unsupported learning format", "HANDOFF_INVALID_FORMAT");
 if (!ALLOWED_SHIFTS.has(preferredShift)) throw new BoundaryIsolationError("Unsupported shift preference", "HANDOFF_INVALID_SHIFT");
 if (utmSource && !/^[a-zA-Z0-9_-]{1,64}$/.test(utmSource)) throw new BoundaryIsolationError("Invalid utmSource token", "HANDOFF_INVALID_UTM");
 if (utmCampaign && !/^[a-zA-Z0-9_-]{1,64}$/.test(utmCampaign)) throw new BoundaryIsolationError("Invalid utmCampaign token", "HANDOFF_INVALID_UTM");

 return Object.freeze({
  locale,
  program,
  format: program === "online-individual-zoom" ? "online" : format,
  preferredShift,
  utmSource,
  utmCampaign,
  liveDispatchPermitted: ERP_INTEGRATION_STATUS.livePrivateExchangeEnabled
 });
}
