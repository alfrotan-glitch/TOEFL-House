import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import worker from "../dist/_worker.js";
import {
 ERP_INTEGRATION_STATUS,
 BoundaryIsolationError,
 projectPublicCatalogFromErp,
 validatePublicLeadHandoffPayload
} from "../erp-boundary-contract.mjs";

const CANONICAL = "https://toeflhouse.com";
const PREVIEW = "https://preview-check.toeflhouse.pages.dev";

function mockEnv(overrides = {}) {
 return {
  CMS_DB: {
   prepare() {
    return { async first() { return null; } };
   }
  },
  ...overrides
 };
}

test("Phase 02 & 10: Single render-blocking stylesheet, CLS reservation, HSTS/COOP headers", async () => {
 for (const path of ["/", "/fa/", "/ps/", "/guides/", "/fa/guides/toefl-ibt-2026/", "/admissions/", "/no-such-route/"]) {
  const r = await worker.fetch(new Request(CANONICAL + path), mockEnv());
  assert.equal(r.headers.get("Strict-Transport-Security"), "max-age=31536000; includeSubDomains", path + " HSTS");
  assert.equal(r.headers.get("Cross-Origin-Opener-Policy"), "same-origin", path + " COOP");
  assert.equal(r.headers.get("X-Frame-Options"), "DENY", path + " XFO");
  assert.equal(r.headers.get("X-Content-Type-Options"), "nosniff", path + " nosniff");
  const csp = r.headers.get("Content-Security-Policy") || "";
  assert.ok(csp.includes("style-src 'self'") && !csp.includes("unsafe-inline"), path + " strict CSP");
  const html = await r.text();
  const stylesheets = [...html.matchAll(/<link[^>]+rel="stylesheet"[^>]*>/g)];
  assert.equal(stylesheets.length, 1, path + " must load exactly one render-blocking stylesheet");
  assert.doesNotMatch(html, /href="\/__th\/v2\/editorial\.css/, path + " must not request separate editorial.css");
 }
 const cssResp = await worker.fetch(new Request(CANONICAL + "/__th/v2/site.css"), mockEnv());
 assert.equal(cssResp.status, 200);
 const css = await cssResp.text();
 assert.ok(css.includes(".admissions-formbox{min-height:560px}"), "CLS min-height reservation on admissions");
 assert.ok(css.includes(".beyond-borders .beyond-borders-card"), "editorial.css folded into site.css");
 assert.ok(css.includes(".program-compare-table"), "program comparison styles included");
 assert.ok(css.includes(".study-tool-card"), "study tool styles included");
 const legacyEd = await worker.fetch(new Request(CANONICAL + "/__th/v2/editorial.css"), mockEnv());
 assert.equal(legacyEd.status, 200, "legacy editorial.css endpoint stays alive for cached HTML");
});

test("Phase 02: Verified Dari/Pashto WOFF2 font memoization, ETag & 304 Not Modified, and safe /assets/aistudio caching", async () => {
 const realFetch = globalThis.fetch;
 const realDigest = crypto.subtle.digest.bind(crypto.subtle);
 const fakeFont = new Uint8Array(90000);
 fakeFont[0] = 0x77; fakeFont[1] = 0x4f; fakeFont[2] = 0x46; fakeFont[3] = 0x32; // wOF2
 const expectedHashHex = "4e3fa217d38fdafc1fea4414ceb58ca5e662cf0ab5fa735a8c8c20e8b42cad92";
 const expectedHashBytes = Uint8Array.from(expectedHashHex.match(/.{2}/g).map(h => parseInt(h, 16))).buffer;
 let upstreamCalls = 0;
 globalThis.fetch = async () => {
  upstreamCalls++;
  return new Response(fakeFont, { status: 200, headers: { "Content-Type": "font/woff2" } });
 };
 crypto.subtle.digest = async (alg, data) => {
  const bytes = data instanceof ArrayBuffer ? new Uint8Array(data) : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  if (bytes.byteLength === fakeFont.byteLength && bytes[0] === 0x77) return expectedHashBytes;
  return realDigest(alg, data);
 };
 try {
  const r1 = await worker.fetch(new Request(CANONICAL + "/__th/v2/font/vazirmatn-33.003.woff2"), mockEnv());
  assert.equal(r1.status, 200);
  assert.equal(upstreamCalls, 1);
  const etag = r1.headers.get("ETag");
  assert.ok(etag, "font response includes ETag");
  const r2 = await worker.fetch(new Request(CANONICAL + "/__th/v2/font/vazirmatn-33.003.woff2"), mockEnv());
  assert.equal(r2.status, 200);
  assert.equal(upstreamCalls, 1, "second font request must serve from isolate memory without upstream fetch");
  const r304 = await worker.fetch(new Request(CANONICAL + "/__th/v2/font/vazirmatn-33.003.woff2", { headers: { "If-None-Match": etag } }), mockEnv());
  assert.equal(r304.status, 304, "matching If-None-Match returns 304 Not Modified");
 } finally {
  globalThis.fetch = realFetch;
  crypto.subtle.digest = realDigest;
 }

 const okAssetEnv = mockEnv({
  LEGACY_CMS: { async fetch() { return new Response("img", { status: 200, headers: { "Cache-Control": "public, max-age=60" } }); } }
 });
 const okAsset = await worker.fetch(new Request(CANONICAL + "/assets/aistudio/logo_4b876aa2.png"), okAssetEnv);
 assert.equal(okAsset.headers.get("Cache-Control"), "public, max-age=31536000, immutable");

 const errAssetEnv = mockEnv({
  LEGACY_CMS: { async fetch() { return new Response("unavailable", { status: 503 }); } }
 });
 const errAsset = await worker.fetch(new Request(CANONICAL + "/assets/aistudio/logo_4b876aa2.png"), errAssetEnv);
 assert.equal(errAsset.status, 503);
 assert.equal(errAsset.headers.get("Cache-Control"), "no-store", "upstream 503 asset errors must never be cached as immutable");
});

test("Phase 04 & 07: Trilingual homepage program comparison matrix + WebSite & FAQPage JSON-LD", async () => {
 for (const [prefix, marker] of [["/", "Compare all programs side by side"], ["/fa/", "مقایسهٔ یک‌جای تمام برنامه‌های آموزشی"], ["/ps/", "د ټولو ښوونیزو پروګرامونو پرتله"]]) {
  const r = await worker.fetch(new Request(CANONICAL + prefix), mockEnv());
  assert.equal(r.status, 200);
  const html = await r.text();
  assert.ok(html.includes('class="program-compare-table"'), prefix + " comparison table");
  assert.ok(html.includes(marker), prefix + " localized summary");
  if (prefix === "/fa/") assert.equal(html.includes("پوهنتون"), false, "Dari purity preserved");
  const ldMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(ldMatch, prefix + " JSON-LD present");
  const nodes = JSON.parse(ldMatch[1]);
  const types = new Set(nodes.map(n => n["@type"]));
  for (const expected of ["EducationalOrganization", "ItemList", "WebSite", "FAQPage"]) {
   assert.ok(types.has(expected), `${prefix} missing JSON-LD @type ${expected}`);
  }
 }
});

test("Phase 05 & 07: All 7 courses × 3 locales expose complete syllabus depth and Course + BreadcrumbList + FAQPage JSON-LD", async () => {
 const courses = [
  "general-english",
  "academic-english",
  "toefl-preparation",
  "special-speaking",
  "professional-writing",
  "teacher-training",
  "online-individual-zoom"
 ];
 for (const prefix of ["/", "/fa/", "/ps/"]) {
  for (const id of courses) {
   const path = `${prefix}courses/${id}/`;
   const r = await worker.fetch(new Request(CANONICAL + path), mockEnv());
   assert.equal(r.status, 200, path);
   const html = await r.text();
   if (prefix === "/fa/") assert.equal(html.includes("پوهنتون"), false, path + " Dari purity");
   assert.doesNotMatch(html, /(?<![\w-])Zoom(?![\w-])/i, path + " no standalone Zoom wording");
   if (["professional-writing", "teacher-training", "online-individual-zoom"].includes(id)) {
    assert.ok(html.includes('id="course-academic-supplement"'), path + " academic supplement rendered");
    const main = html.match(/<main[\s\S]*?<\/main>/)[0];
    const applyLinks = [...main.matchAll(/href="([^"]*admissions\/\?program=[^"]*)"/g)];
    assert.equal(applyLinks.length, 2, path + " maintains exact 2 CTA links in <main>");
   }
   const ldMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
   assert.ok(ldMatch, path + " JSON-LD");
   const nodes = JSON.parse(ldMatch[1]);
   const types = new Set(nodes.map(n => n["@type"]));
   assert.ok(types.has("Course"), path + " Course schema");
   assert.ok(types.has("BreadcrumbList"), path + " BreadcrumbList schema");
   assert.ok(types.has("FAQPage"), path + " FAQPage schema");
  }
 }
});

test("Phase 06: Interactive 2026 TOEFL 1–6 Band Planner & Informal Pathway Advisor progressive enhancement and zero-PII guarantees", async () => {
 for (const prefix of ["/", "/fa/", "/ps/"]) {
  const toeflCourse = await (await worker.fetch(new Request(`${CANONICAL}${prefix}courses/toefl-preparation/`), mockEnv())).text();
  assert.ok(toeflCourse.includes('id="toefl-band-planner"'), prefix + " TOEFL course band planner");
  assert.ok(toeflCourse.includes("/__th/v2/study-tools.js?v="), prefix + " study-tools.js loaded");

  const toeflGuide = await (await worker.fetch(new Request(`${CANONICAL}${prefix}guides/toefl-ibt-2026/`), mockEnv())).text();
  assert.ok(toeflGuide.includes('id="toefl-band-planner"'), prefix + " TOEFL 2026 guide band planner");

  const guidesHub = await (await worker.fetch(new Request(`${CANONICAL}${prefix}guides/`), mockEnv())).text();
  assert.ok(guidesHub.includes('id="pathway-advisor"'), prefix + " guides hub pathway advisor");
 }

 const scriptResp = await worker.fetch(new Request(CANONICAL + "/__th/v2/study-tools.js"), mockEnv());
 assert.equal(scriptResp.status, 200);
 const script = await scriptResp.text();
 for (const forbidden of ["fetch(", "XMLHttpRequest", "sendBeacon", "localStorage", "sessionStorage", "document.cookie"]) {
  assert.equal(script.includes(forbidden), false, "study-tools.js must not use " + forbidden);
 }

 // Execute study-tools.js in an isolated VM against mock DOM controls
 const skillHandlers = [], presetHandlers = {}, advisorHandlers = [];
 const skillSelects = ["5.0", "4.5", "4.0", "4.5"].map(v => ({
  value: v,
  addEventListener(ev, fn) { if (ev === "change") skillHandlers.push(fn); }
 }));
 const presetBtn = {
  getAttribute(k) { return k === "data-toefl-preset" ? "5.5" : null; },
  addEventListener(ev, fn) { if (ev === "click") presetHandlers["5.5"] = fn; }
 };
 const overallEl = { textContent: "" }, metaEl = { textContent: "" }, adviceEl = { textContent: "" };
 const plannerMock = {
  dataset: { cefrLabel: "CEFR", legacyLabel: "0-120", adviceFoundation: "Found", adviceAcademic: "Acad", adviceAdvanced: "Adv" },
  querySelectorAll(sel) {
   if (sel === "[data-toefl-skill]") return skillSelects;
   if (sel === "[data-toefl-preset]") return [presetBtn];
   return [];
  },
  querySelector(sel) {
   return { "[data-toefl-overall]": overallEl, "[data-toefl-meta]": metaEl, "[data-toefl-advice]": adviceEl }[sel] || null;
  }
 };

 const comfortEl = { value: "beginner", addEventListener(ev, fn) { if (ev === "change") advisorHandlers.push(fn); } };
 const goalOptions = [
  { value: "toefl-preparation", getAttribute() { return "TOEFL Prep"; } },
  { value: "academic-english", getAttribute() { return "EAP"; } }
 ];
 const goalEl = {
  value: "toefl-preparation",
  get selectedOptions() { return goalOptions.filter(o => o.value === this.value); },
  addEventListener(ev, fn) { if (ev === "change") advisorHandlers.push(fn); }
 };
 const formatEl = { value: "campus", addEventListener(ev, fn) { if (ev === "change") advisorHandlers.push(fn); } };
 const advTitle = { textContent: "" }, advReason = { textContent: "" };
 const advCourse = { href: "", setAttribute(k, v) { if (k === "href") this.href = v; } };
 const advApply = { href: "", setAttribute(k, v) { if (k === "href") this.href = v; } };
 const advisorMock = {
  dataset: {
   prefix: "/fa/",
   onlineName: "Online 1:1",
   generalName: "General English",
   reasonFoundation: "Start with foundation",
   reasonOnline: "Online tailored",
   reasonDirect: "Direct match"
  },
  querySelector(sel) {
   return {
    "[data-advisor-comfort]": comfortEl,
    "[data-advisor-goal]": goalEl,
    "[data-advisor-format]": formatEl,
    "[data-advisor-title]": advTitle,
    "[data-advisor-reason]": advReason,
    "[data-advisor-course]": advCourse,
    "[data-advisor-apply]": advApply
   }[sel] || null;
  }
 };

 runInNewContext(script, {
  document: {
   querySelector(sel) {
    if (sel === "[data-toefl-planner]") return plannerMock;
    if (sel === "[data-pathway-advisor]") return advisorMock;
    return null;
   }
  },
  parseFloat, isFinite, Math, encodeURIComponent
 });

 assert.equal(overallEl.textContent, "4.5 / 6.0");
 assert.equal(metaEl.textContent, "CEFR: B2 · 0-120: 83–94");
 assert.equal(adviceEl.textContent, "Acad");
 presetHandlers["5.5"]();
 assert.equal(overallEl.textContent, "5.5 / 6.0");
 assert.equal(adviceEl.textContent, "Adv");

 // Beginner + TOEFL goal on campus -> recommends General English foundation first
 assert.equal(advTitle.textContent, "General English");
 assert.equal(advCourse.href, "/fa/courses/general-english/");
 assert.equal(advApply.href, "/fa/admissions/?program=general-english");

 // Switching format to online -> recommends 1-to-1 Google Meet with &format=online
 formatEl.value = "online";
 advisorHandlers[0]();
 assert.equal(advTitle.textContent, "Online 1:1");
 assert.equal(advApply.href, "/fa/admissions/?program=online-individual-zoom&format=online");
});

test("Phase 08: /llms.txt and /llms-full.txt serve factual AI manifests, redirect from legacy hosts, and enforce preview noindex", async () => {
 const short = await worker.fetch(new Request(CANONICAL + "/llms.txt"), mockEnv());
 assert.equal(short.status, 200);
 assert.match(short.headers.get("Content-Type") || "", /^text\/plain/);
 assert.equal(short.headers.get("X-Robots-Tag"), null);
 const shortText = await short.text();
 assert.ok(shortText.includes("# The TOEFL House"));
 assert.ok(shortText.includes("AFN 500/month"));
 assert.ok(shortText.includes("Google Meet"));
 assert.doesNotMatch(shortText, /(?<![\w-])Zoom(?![\w-])/i);

 const full = await worker.fetch(new Request(CANONICAL + "/llms-full.txt"), mockEnv());
 assert.equal(full.status, 200);
 const fullText = await full.text();
 const routeCount = (fullText.match(/^- https:\/\/toeflhouse\.com\//gm) || []).length;
 assert.equal(routeCount, 81, "llms-full.txt lists all 81 canonical trilingual routes");

 const previewLlms = await worker.fetch(new Request(PREVIEW + "/llms.txt"), mockEnv());
 assert.equal(previewLlms.status, 200);
 assert.match(previewLlms.headers.get("X-Robots-Tag") || "", /noindex/);

 const postMethod = await worker.fetch(new Request(CANONICAL + "/llms.txt", { method: "POST" }), mockEnv());
 assert.equal(postMethod.status, 405);

 const aliasRedirect = await worker.fetch(new Request("https://www.toeflhouse.com/llms.txt"), mockEnv());
 assert.equal(aliasRedirect.status, 301);
 assert.equal(aliasRedirect.headers.get("Location"), "https://toeflhouse.com/llms.txt");
});

test("Phase 13: site.js preserves sanitized UTM parameters across admissions language switches and rejects unsafe tokens", () => {
 const siteJs = readFileSync(new URL("../site.js", import.meta.url), "utf8");
 const link = { href: "/ps/admissions/", getAttribute() { return this.href; }, setAttribute(k, v) { if (k === "href") this.href = v; } };
 const opt = (v, t) => ({ value: v, textContent: t, disabled: false, getAttribute() { return ""; } });
 const sel = (arr, init) => {
  const options = arr.map(([v, t]) => opt(v, t));
  return { options, value: init, get selectedOptions() { return options.filter(o => o.value === this.value); } };
 };
 const program = sel([["toefl-preparation", "TOEFL"]], "toefl-preparation");
 const format = sel([["campus", "Campus"], ["online", "Online"]], "campus");
 const time = sel([["morning", "Morning"]], "morning");
 const form = {
  querySelector(s) { return { "#v2-program": program, "#v2-format": format, "#v2-when": time }[s] || null; },
  addEventListener() {},
  getAttribute() { return "fa"; },
  checkValidity() { return true; }
 };
 runInNewContext(siteJs, {
  document: {
   getElementById(id) { return id === "v2-enquiry-form" ? form : null; },
   querySelector() { return null; },
   querySelectorAll() { return [link]; }
  },
  location: {
   search: "?program=toefl-preparation&when=morning&utm_source=instagram&utm_campaign=qaws_1405",
   hash: "",
   pathname: "/fa/admissions/",
   href: "https://toeflhouse.com/fa/admissions/?program=toefl-preparation&when=morning&utm_source=instagram&utm_campaign=qaws_1405",
   origin: "https://toeflhouse.com"
  },
  URLSearchParams,
  URL,
  sessionStorage: { getItem() { return null; }, setItem() {} },
  console
 });
 assert.equal(link.href, "/ps/admissions/?program=toefl-preparation&format=campus&when=morning&utm_source=instagram&utm_campaign=qaws_1405");
});

test("Phase 14: ERP <-> Public Web boundary contract enforces strict least-privilege isolation and blocks PII/financial fields", () => {
 assert.equal(ERP_INTEGRATION_STATUS.livePrivateExchangeEnabled, false);
 assert.equal(ERP_INTEGRATION_STATUS.mode, "boundary-contract-only");

 const cleanCatalog = projectPublicCatalogFromErp({
  offerings: [
   { id: "general-english", durationCode: "P2M", intakeOpen: true, deliveryModes: ["campus", "online"] },
   { id: "unlisted-internal-draft", durationCode: "P1M", intakeOpen: true }
  ],
  timetable: [
   { id: "shift-1", timeEn: "Men 6:20–7:30 AM · Women 6:30–7:40 AM", timeFa: "برادران ۶:۲۰ · خواهران ۶:۳۰", open: true, popular: true }
  ]
 });
 assert.equal(cleanCatalog.offerings.length, 1);
 assert.equal(cleanCatalog.offerings[0].id, "general-english");
 assert.equal(cleanCatalog.timetable.length, 1);

 for (const leakedField of ["student_id", "phone", "email", "password_hash", "journal_entries", "payroll", "attendance", "assessment_attempt"]) {
  assert.throws(
   () => projectPublicCatalogFromErp({ offerings: [{ id: "general-english", nested: { [leakedField]: "secret" } }] }),
   BoundaryIsolationError,
   "must reject private ERP field: " + leakedField
  );
 }

 const validLead = validatePublicLeadHandoffPayload({
  locale: "fa",
  program: "online-individual-zoom",
  format: "campus",
  preferredShift: "morning",
  utmSource: "facebook",
  utmCampaign: "qaws_1405"
 });
 assert.equal(validLead.format, "online", "online-individual-zoom normalizes format to online");
 assert.equal(validLead.liveDispatchPermitted, false);

 assert.throws(
  () => validatePublicLeadHandoffPayload({ locale: "en", program: "general-english", format: "campus", email: "student@example.com" }),
  BoundaryIsolationError
 );
});
