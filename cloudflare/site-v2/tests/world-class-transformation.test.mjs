import test from "node:test";
import assert from "node:assert/strict";
import { statSync } from "node:fs";
import worker from "../dist/_worker.js";
import {
  ERP_INTEGRATION_STATUS,
  FORBIDDEN_PRIVATE_ERP_KEYS,
  projectCatalogForPublicWeb,
  validatePublicAdmissionLeadDraft
} from "../erp-boundary-contract.mjs";

const allIds = [
  "general-english",
  "academic-english",
  "toefl-preparation",
  "special-speaking",
  "professional-writing",
  "teacher-training",
  "online-individual-zoom"
];

const mainCms = {
  locales: {
    en: {
      programs: allIds.map((id, i) => ({
        id,
        title: "English program " + i,
        summary: "Program details",
        duration: id === "toefl-preparation" ? "4 months" : "2 months"
      })),
      stats: {
        graduates: "6,000+",
        graduatesLabel: "Graduates",
        toeflTakers: "500+",
        toeflLabel: "Candidates",
        universityAdmissions: "100+",
        universityLabel: "Admissions"
      },
      faq: {
        items: [
          { q: "Is placement free?", a: "Yes" },
          { q: "Email required?", a: "No" },
          { q: "Online available?", a: "By arrangement" }
        ]
      }
    },
    fa: {
      programs: allIds.map((id, i) => ({
        id,
        title: "کورس " + i,
        summary: "معلومات کورس",
        duration: id === "toefl-preparation" ? "۴ ماه" : "۲ ماه"
      })),
      stats: {
        graduates: "۶۰۰۰+",
        graduatesLabel: "فارغان",
        toeflTakers: "۵۰۰+",
        toeflLabel: "شاگردان",
        universityAdmissions: "۱۰۰+",
        universityLabel: "پذیرش"
      },
      faq: {
        items: [
          { q: "آیا تعیین سطح رایگان است؟", a: "بلی" },
          { q: "آیا ایمیل ضروری است؟", a: "نخیر" },
          { q: "آیا صنف آنلاین است؟", a: "با هماهنگی" }
        ]
      }
    }
  }
};

const psCms = {
  programs: allIds.map((id, i) => ({
    id,
    title: "پروګرام " + i,
    summary: "زده کړې",
    duration: id === "toefl-preparation" ? "څلور میاشتې" : "دوه میاشتې"
  })),
  statistics: [
    { value: "۶۰۰۰+", label: "فارغان" },
    { value: "۵۰۰+", label: "شاګردان" },
    { value: "۱۰۰+", label: "منل شوي" }
  ],
  faq: {
    items: [
      { q: "آیا سویې معلومول وړیا دي؟", a: "هو" },
      { q: "آیا ایمیل پکار دی؟", a: "نه" },
      { q: "آنلاین زده‌کړه", a: "هو" }
    ]
  }
};

function env() {
  return {
    CMS_DB: {
      prepare(sql) {
        return {
          async first() {
            return {
              body: JSON.stringify(sql.includes("pashto_content") ? psCms : mainCms),
              revision: 40
            };
          }
        };
      }
    }
  };
}

test("Single consolidated stylesheet and strict Worker/Edge/CSS/JS byte budgets", async () => {
  const edgeBytes = statSync("cloudflare/pages-edge/worker.mjs").size;
  const workerBytes = statSync("cloudflare/site-v2/dist/_worker.js").size;
  const cssBytes = statSync("cloudflare/site-v2/site.css").size;
  const jsBytes = statSync("cloudflare/site-v2/site.js").size;
  assert.ok(edgeBytes < 25000, `Edge worker exceeded 25 KB: ${edgeBytes}`);
  assert.ok(workerBytes < 400000, `Compiled worker exceeded 400 KB: ${workerBytes}`);
  assert.ok(cssBytes < 75000, `site.css exceeded 75 KB: ${cssBytes}`);
  assert.ok(jsBytes < 10000, `site.js exceeded 10 KB: ${jsBytes}`);

  for (const route of ["/", "/fa/", "/ps/", "/courses/academic-english/", "/guides/"]) {
    const res = await worker.fetch(new Request("https://toeflhouse.com" + route), env());
    assert.equal(res.status, 200, route);
    const html = await res.text();
    const cssLinks = [...html.matchAll(/<link[^>]+rel="stylesheet"[^>]*>/gi)];
    assert.equal(cssLinks.length, 1, `Expected 1 consolidated stylesheet on ${route}, got ${cssLinks.length}`);
    assert.doesNotMatch(html, /editorial\.css/, `Separate editorial.css request should be eliminated on ${route}`);
  }
});

test("Security headers (HSTS, COOP, CSP, X-Frame-Options) enforced across home, courses, guides, and 404", async () => {
  for (const [route, expectedStatus] of [
    ["/", 200],
    ["/fa/", 200],
    ["/ps/", 200],
    ["/admissions/", 200],
    ["/courses/toefl-preparation/", 200],
    ["/guides/", 200],
    ["/guides/toefl-ibt-2026/", 200],
    ["/unknown-missing-route/", 404]
  ]) {
    const res = await worker.fetch(new Request("https://toeflhouse.com" + route), env());
    assert.equal(res.status, expectedStatus, route);
    assert.match(res.headers.get("Strict-Transport-Security") || "", /max-age=31536000/);
    assert.equal(res.headers.get("Cross-Origin-Opener-Policy"), "same-origin");
    assert.equal(res.headers.get("X-Frame-Options"), "DENY");
    assert.equal(res.headers.get("X-Content-Type-Options"), "nosniff");
    assert.match(res.headers.get("Content-Security-Policy") || "", /default-src 'self'/);
  }
});

test("AI / Answer Engine Optimization manifests (/llms.txt and /llms-full.txt) serve verified institutional facts", async () => {
  for (const path of ["/llms.txt", "/llms-full.txt"]) {
    const res = await worker.fetch(new Request("https://toeflhouse.com" + path), env());
    assert.equal(res.status, 200, path);
    assert.match(res.headers.get("Content-Type") || "", /^text\/plain;\s*charset=utf-8/i);
    assert.match(res.headers.get("Strict-Transport-Security") || "", /max-age=31536000/);
    assert.equal(res.headers.get("Cross-Origin-Opener-Policy"), "same-origin");
    const body = await res.text();
    assert.match(body, /TOEFL House/);
    assert.match(body, /Dasht-e-Barchi, Kabul/);
    assert.match(body, /\+93 794 357 509/);
    assert.match(body, /AFN 500/);
    assert.match(body, /AFN 1,000/);
    assert.match(body, /AFN 2,000/);
    assert.match(body, /does not guarantee indexing, citation, or discoverability/i);
    assert.doesNotMatch(body, /خانه موفقیت/, "Must never publish retired institutional names");
    assert.doesNotMatch(body, /TOEFL Preparation:\s*AFN\s*[0-9]/i, "Must never invent unconfirmed fees");

    const head = await worker.fetch(new Request("https://toeflhouse.com" + path, { method: "HEAD" }), env());
    assert.equal(head.status, 200);
    assert.equal(await head.text(), "");

    const post = await worker.fetch(new Request("https://toeflhouse.com" + path, { method: "POST" }), env());
    assert.equal(post.status, 405);

    const preview = await worker.fetch(new Request("https://preview.toeflhouse.pages.dev" + path), env());
    assert.equal(preview.status, 200);
    assert.match(preview.headers.get("X-Robots-Tag") || "", /noindex/);
  }
  const robots = await (await worker.fetch(new Request("https://toeflhouse.com/robots.txt"), env())).text();
  assert.match(robots, /Allow: \//);
  assert.doesNotMatch(robots, /Disallow:\s*\/llms/i);
});

test("General English beginner-entry positioning surfaces zero-English Pre-Starter in all three languages", async () => {
  const origin = "https://toeflhouse.com";
  // 1. General English course page: zero-English Pre-Starter framing + enrollment block.
  for (const prefix of ["/", "/fa/", "/ps/"]) {
    const html = await (await worker.fetch(new Request(origin + prefix + "courses/general-english/"), env())).text();
    assert.match(html, /Pre-Starter/, `Missing Pre-Starter on ${prefix} General English`);
    assert.match(html, /AFN 500|۵۰۰ افغانی|۵۰۰ افغانۍ/, `Missing AFN 500 on ${prefix} General English`);
    assert.match(html, /ge-enrollment/, `Missing ge-enrollment block on ${prefix} General English`);
    assert.match(html, /id="ge-enroll-title"/, `Missing ge-enroll-title on ${prefix} General English`);
    // All admissions links inside GE main point to the general-english program.
    const admLinks = [...html.matchAll(/<a[^>]+href="([^"]*admissions\/[^"]*)"/g)].map((m) => m[1]);
    for (const href of admLinks) {
      if (href.includes("admissions/")) assert.ok(href.endsWith("admissions/?program=general-english"), `Unexpected admissions link: ${href}`);
    }
  }

  // 2. Homepage: zero-English entry positioning in all three languages.
  for (const prefix of ["/", "/fa/", "/ps/"]) {
    const html = await (await worker.fetch(new Request(origin + prefix), env())).text();
    assert.match(html, /Pre-Starter/, `Missing Pre-Starter on ${prefix} homepage`);
    // EN uses "AFN 500"; Dari/Pashto use localized 500 افغانی / ۵۰۰ افغانۍ.
    assert.match(html, /AFN 500|۵۰۰ افغانی|۵۰۰ افغانۍ/, `Missing AFN 500 on ${prefix} homepage`);
  }

  // 3. Program comparison row + Pathway Advisor beginner comfort across all three languages.
  for (const prefix of ["/", "/fa/", "/ps/"]) {
    const homeHtml = await (await worker.fetch(new Request(origin + prefix), env())).text();
    const catalog=await (await worker.fetch(new Request(origin+prefix+"programs/"),env())).text();
    assert.doesNotMatch(homeHtml,/program-compare-table/);
    assert.match(catalog,/program-compare-table/,`Missing catalog compare table on ${prefix}`);
    // Pathway advisor appears on guides and admissions pages.
    for (const page of [prefix + "guides/", prefix + "admissions/"]) {
      const pageHtml = await (await worker.fetch(new Request(origin + page), env())).text();
      assert.match(pageHtml, /id="pathway-advisor"/, `Missing pathway advisor on ${page}`);
    }
  }
});

test("Choosing English Courses in Kabul guide renders a localized four-program pathway strip", async () => {
  const origin = "https://toeflhouse.com";
  for (const prefix of ["/", "/fa/", "/ps/"]) {
    const html = await (await worker.fetch(new Request(origin + prefix + "guides/english-courses-kabul/"), env())).text();
    assert.match(html, /guide-pathway-links/, `Missing pathway strip on ${prefix}`);
    assert.match(html, /courses\/general-english\//, `Missing GE link on ${prefix}`);
    assert.match(html, /courses\/special-speaking\//, `Missing Special Speaking link on ${prefix}`);
    assert.match(html, /courses\/academic-english\//, `Missing EAP link on ${prefix}`);
    assert.match(html, /courses\/toefl-preparation\//, `Missing TOEFL link on ${prefix}`);
    // The guide is tied to general-english in all three languages.
    assert.match(html, /guide-course[^>]*href="[^"]*courses\/general-english\/"/, `Guide not linked to general-english on ${prefix}`);
  }
});

test("Dari register and Pashto authenticity are enforced across served pages", async () => {
  const origin = "https://toeflhouse.com";
  const pages = ["/", "/courses/general-english/", "/guides/", "/guides/english-courses-kabul/", "/guides/english-for-beginners/", "/admissions/"];
  // 1. Dari pages must never use Pashto-only terms or retired names.
  for (const path of pages) {
    const html = await (await worker.fetch(new Request(origin + "/fa/" + path.replace(/^\//, "")), env())).text();
    assert.doesNotMatch(html, /پوهنتون/, `Dari leaked Pashto term on /fa${path}`);
    assert.doesNotMatch(html, /خانه موفقیت/, `Dari leaked retired name on /fa${path}`);
  }
  // 2. Dari guide content uses natural Dari terminology.
  const faGuide = await (await worker.fetch(new Request(origin + "/fa/guides/english-courses-kabul/"), env())).text();
  assert.match(faGuide, /دانشگاه/, "Dari guide should use دانشگاه");
  assert.match(faGuide, /برنامه/, "Dari guide should use برنامه");
  // 3. Pashto pages must not leak Dari-only terms into Pashto.
  for (const path of ["/", "/courses/general-english/", "/guides/", "/guides/english-courses-kabul/"]) {
    const html = await (await worker.fetch(new Request(origin + "/ps/" + path.replace(/^\//, "")), env())).text();
    assert.match(html, /پوهنتون/, `Pashto should use پوهنتون on /ps${path}`);
  }
});

test("llms.txt / llms-full.txt carry exact NAP, lookalike disambiguation and zero-English Pre-Starter FAQ", async () => {
  const origin = "https://toeflhouse.com";
  const full = await (await worker.fetch(new Request(origin + "/llms-full.txt"), env())).text();
  const summary = await (await worker.fetch(new Request(origin + "/llms.txt"), env())).text();

  // Exact NAP — no drift to "Mughaza Stop" or "District 13".
  assert.match(full, /Opposite Jalili Center, Maghaza Station, Dasht-e-Barchi, Kabul, Afghanistan/);
  assert.doesNotMatch(full, /Mughaza Stop/, "Must not use drifted Mughaza Stop address");
  assert.doesNotMatch(full, /District 13/, "Must not use District 13 address fragment");

  // Lookalike disambiguation.
  assert.match(full, /Pul-e-Khushk/, "Must disambiguate TOEFL Academy lookalike");
  assert.match(full, /Koteh Sangi/, "Must disambiguate Kabul TOEFL School lookalike");
  assert.match(full, /Rawalpindi/, "Must disambiguate My TOEFL House (Pakistan) lookalike");
  assert.match(summary, /Opposite Jalili Center, Maghaza Station, Dasht-e-Barchi, Kabul, Afghanistan/);

  // Institutional hubs are discoverable from the short summary manifest,
  // and every locale variant appears in the full route directory.
  for (const hub of ["/programs/", "/about/", "/faculty/", "/students/"]) {
    assert.ok(summary.includes("https://toeflhouse.com" + hub), "llms.txt missing hub " + hub);
    for (const prefix of ["/fa", "/ps"]) {
      assert.ok(full.includes("https://toeflhouse.com" + prefix + hub), "llms-full.txt missing " + prefix + hub);
    }
  }

  // Zero-English Pre-Starter FAQ + program pathway.
  assert.match(full, /zero prior English/i, "Must include zero-prior-English FAQ");
  assert.match(full, /Pre-Starter/, "Must reference Pre-Starter");

  // Trilingual general-english canonical links.
  assert.match(summary, /https:\/\/toeflhouse\.com\/fa\/courses\/general-english\//);
  assert.match(summary, /https:\/\/toeflhouse\.com\/ps\/courses\/general-english\//);
  assert.match(summary, /https:\/\/toeflhouse\.com\/courses\/general-english\//);
});

test("Interactive study tools, comparison matrix, and academic course supplements render across all 3 languages", async () => {
  const scriptRes = await worker.fetch(new Request("https://toeflhouse.com/__th/v2/study-tools.js"), env());
  assert.equal(scriptRes.status, 200);
  assert.match(scriptRes.headers.get("Content-Type") || "", /javascript/);
  assert.match(await scriptRes.text(), /data-toefl-planner/);

  for (const prefix of ["/", "/fa/", "/ps/"]) {
    // 1. Homepage program comparison matrix + WebSite & FAQPage JSON-LD
    const homeHtml = await (await worker.fetch(new Request("https://toeflhouse.com" + prefix), env())).text();
    const catalog=await (await worker.fetch(new Request("https://toeflhouse.com"+prefix+"programs/"),env())).text();
    assert.match(catalog,/class="program-compare-table"/,`Missing comparison matrix on ${prefix}`);
    assert.match(homeHtml, /"@type":"WebSite"/, `Missing WebSite schema on ${prefix}`);
    assert.match(homeHtml, /"@type":"FAQPage"/, `Missing FAQPage schema on ${prefix}`);
    if (prefix === "/fa/") assert.doesNotMatch(homeHtml, /پوهنتون/, "No Pashto university term in Dari home");

    // 2. Guides hub + Admissions interactive Pathway Advisor
    for (const advisorPage of [prefix + "guides/", prefix + "admissions/"]) {
      const pageHtml = await (await worker.fetch(new Request("https://toeflhouse.com" + advisorPage), env())).text();
      assert.match(pageHtml, /id="pathway-advisor"/, `Missing pathway advisor on ${advisorPage}`);
      assert.match(pageHtml, /study-tools\.js\?v=/, `Missing study-tools.js on ${advisorPage}`);
      if (prefix === "/fa/") assert.doesNotMatch(pageHtml, /پوهنتون/);
    }

    // 3. TOEFL Preparation & 2026 TOEFL Guide interactive 1-6 Band Target Planner
    for (const toeflRoute of [prefix + "courses/toefl-preparation/", prefix + "guides/toefl-ibt-2026/"]) {
      const toeflHtml = await (await worker.fetch(new Request("https://toeflhouse.com" + toeflRoute), env())).text();
      assert.match(toeflHtml, /id="toefl-band-planner"/, `Missing TOEFL band planner on ${toeflRoute}`);
      assert.match(toeflHtml, /study-tools\.js\?v=/, `Missing study-tools.js on ${toeflRoute}`);
      if (prefix === "/fa/") assert.doesNotMatch(toeflHtml, /پوهنتون/);
    }

    // 4. Deep academic curriculum supplements + FAQPage schema on previously thin courses
    for (const courseId of ["professional-writing", "teacher-training", "online-individual-zoom"]) {
      const courseRoute = prefix + "courses/" + courseId + "/";
      const courseHtml = await (await worker.fetch(new Request("https://toeflhouse.com" + courseRoute), env())).text();
      assert.match(courseHtml, /id="course-academic-supplement"/, `Missing academic supplement on ${courseRoute}`);
      assert.match(courseHtml, /"@type":"FAQPage"/, `Missing FAQPage schema on ${courseRoute}`);
      if (prefix === "/fa/") assert.doesNotMatch(courseHtml, /پوهنتون/);
    }
  }
});

test("Public Web <-> Independent Frappe / ERPNext ERP boundary contract stays isolated and fail-closed", () => {
  assert.equal(ERP_INTEGRATION_STATUS.livePrivateExchangeEnabled, false);
  assert.equal(ERP_INTEGRATION_STATUS.erpRepositoryCoupling, "none");
  assert.equal(ERP_INTEGRATION_STATUS.persistenceInPublicWebsite, "forbidden");
  assert.match(ERP_INTEGRATION_STATUS.institutionalErpSystem, /Frappe Framework \/ ERPNext/);
  assert.ok(FORBIDDEN_PRIVATE_ERP_KEYS.includes("doctype"));
  assert.ok(FORBIDDEN_PRIVATE_ERP_KEYS.includes("payment_entry"));

  const projected = projectCatalogForPublicWeb([
    {
      id: "general-english",
      title: "General English",
      summary: "Five stages",
      duration: "1-2 months",
      unapprovedExtraField: "dropped"
    },
    {
      id: "unlisted-internal-workshop",
      title: "Internal"
    }
  ]);
  assert.equal(projected.length, 1);
  assert.equal(projected[0].id, "general-english");
  assert.equal("unapprovedExtraField" in projected[0], false);

  // Reject any private Frappe DocType, student, accounting, or academic payload
  for (const badField of ["doctype", "payment_entry", "sales_invoice", "student_id", "tazkira", "api_secret"]) {
    assert.throws(
      () => projectCatalogForPublicWeb([{ id: "general-english", title: "GE", [badField]: "secret" }]),
      /Security boundary violation/
    );
    const badLead = validatePublicAdmissionLeadDraft({ program: "general-english", [badField]: "x" });
    assert.equal(badLead.ok, false);
    assert.match(badLead.error, /^FORBIDDEN_FIELD:/);
  }

  const validLead = validatePublicAdmissionLeadDraft({
    program: "online-individual-zoom",
    format: "campus",
    when: "morning",
    locale: "fa",
    utmSource: "website",
    utmCampaign: "qaws_1405_semester"
  });
  assert.equal(validLead.ok, true);
  assert.equal(validLead.liveDispatchPermitted, false);
  assert.equal(validLead.contractVersion, "v1-frappe-draft");
  assert.equal(validLead.dto.format, "online", "Online-only program must normalize format to online");

  const rejectedPii = validatePublicAdmissionLeadDraft({
    program: "general-english",
    studentName: "Alice"
  });
  assert.equal(rejectedPii.ok, false);
  assert.equal(rejectedPii.error, "UNAPPROVED_FIELD:studentName");
});

test("Campus asset binding cache invalidates immediately on upstream failure and never serves stale broken campus URLs", async () => {
  let healthy = true;
  const mockCampusAssets = {
    async fetch() {
      if (!healthy) {
        return new Response("upstream unavailable", { status: 503, headers: { "Content-Type": "text/plain" } });
      }
      return new Response(new Uint8Array([82, 73, 70, 70]), {
        status: 200,
        headers: { "Content-Type": "image/webp" }
      });
    }
  };
  const testEnv = { ...env(), CAMPUS_ASSETS: mockCampusAssets };

  // 1. Healthy binding serves verified campus WebP illustration on homepage
  const okHome = await (await worker.fetch(new Request("https://toeflhouse.com/"), testEnv)).text();
  assert.match(okHome, /\/assets\/campus\/toefl-campus-1536\.webp/);

  // 2. Simulate service failure on /assets/campus/toefl-campus-640.webp -> returns 404 AND invalidates positive cache
  healthy = false;
  const failedAsset = await worker.fetch(
    new Request("https://toeflhouse.com/assets/campus/toefl-campus-640.webp"),
    testEnv
  );
  assert.equal(failedAsset.status, 404);

  // 3. Subsequent homepage render immediately omits the campus WebP showcase while keeping the safe hero fallback
  const fallbackHome = await (await worker.fetch(new Request("https://toeflhouse.com/"), testEnv)).text();
  assert.doesNotMatch(fallbackHome, /\/assets\/campus\/toefl-campus-(?:640|1536)\.webp/);
  assert.match(fallbackHome, /\/assets\/aistudio\/FB_IMG_1793645643808_dad823ce\.jpg/);
});

test("All 108 canonical trilingual routes, all 432 alias redirects, preview read-only 403 guards, and valid JSON-LD schemas pass", async () => {
  const courses = [
    "general-english",
    "academic-english",
    "toefl-preparation",
    "special-speaking",
    "professional-writing",
    "teacher-training",
    "ielts-preparation",
    "online-individual-zoom"
  ];
  const guides = [
    "english-courses-kabul",
    "intensive-english-course",
    "why-learners-cannot-speak-english",
    "grammar-before-speaking",
    "toefl-ibt-2026",
    "speaking-practice",
    "english-for-beginners",
    "learn-english-online",
    "daily-english-study-plan",
    "english-grammar-practice",
    "english-vocabulary-practice",
    "english-pronunciation-practice",
    "academic-reading-writing",
    "english-listening-practice",
    "english-job-interview",
    "everyday-english-conversation",
    "got-it-series",
    "active-skills-for-reading",
    "longman-academic-writing",
    "contemporary-topics"
  ];
  const faculty = ["mohammad-zia-jubran-arifi"];
  const routes = [];
  for (const prefix of ["/", "/fa/", "/ps/"]) {
    routes.push(prefix, `${prefix}admissions/`, `${prefix}guides/`, `${prefix}faculty/`, `${prefix}students/`, `${prefix}programs/`, `${prefix}about/`);
    for (const c of courses) routes.push(`${prefix}courses/${c}/`);
    for (const g of guides) routes.push(`${prefix}guides/${g}/`);
    for (const f of faculty) routes.push(`${prefix}faculty/${f}/`);
  }
  assert.equal(routes.length, 108, "Expected 108 canonical trilingual routes");

  // Verify all 108 canonical routes return 200 OK with valid JSON-LD and zero unverified ratings
  for (const route of routes) {
    const res = await worker.fetch(new Request("https://toeflhouse.com" + route), env());
    assert.equal(res.status, 200, `Canonical route failed: ${route}`);
    const html = await res.text();
    const scripts = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    assert.ok(scripts.length >= 1, `Missing JSON-LD on ${route}`);
    for (const [, rawJson] of scripts) {
      const parsed = JSON.parse(rawJson);
      assert.ok(parsed, `Invalid JSON-LD on ${route}`);
      assert.doesNotMatch(rawJson, /"aggregateRating"|"reviewRating"/i, `Forbidden unverified rating on ${route}`);
    }
  }

  // Verify all 432 exact alias redirects (2 hosts x 108 routes x 2 methods = 420)
  let redirectCount = 0;
  for (const host of ["toeflhouse.pages.dev", "www.toeflhouse.com"]) {
    for (const route of routes) {
      for (const method of ["GET", "HEAD"]) {
        const r = await worker.fetch(new Request(`https://${host}${route}`, { method }), env());
        assert.equal(r.status, 301, `${method} https://${host}${route}`);
        assert.equal(r.headers.get("Location"), `https://toeflhouse.com${route}`);
        redirectCount++;
      }
    }
  }
  assert.equal(redirectCount, 432);

  // Verify preview host read-only mutation guard (403) and host-gated conversion script
  for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
    const mut = await worker.fetch(new Request("https://preview.toeflhouse.pages.dev/api/content", { method }), env());
    assert.equal(mut.status, 403, `Preview must reject ${method} with 403`);
  }
  const engagementJs = await (
    await worker.fetch(new Request("https://preview.toeflhouse.pages.dev/__th/engagement-v1.js"), env())
  ).text();
  assert.match(engagementJs, /if\(location\.hostname!=="toeflhouse\.com"&&location\.hostname!=="toeflhouse\.pages\.dev"\)\s*return;/);
});



test("Beginner messaging is actionable, factual and does not imply a compulsory program sequence", async () => {
 const origin="https://toeflhouse.com";
 for(const [prefix,marker] of [["/","Before you enroll"],["/fa/","پیش از ثبت‌نام"],["/ps/","له نوم‌لیکنې مخکې"]]){
  const home=await (await worker.fetch(new Request(origin+prefix),env())).text();
  const course=await (await worker.fetch(new Request(origin+prefix+"courses/general-english/"),env())).text();
  const guide=await (await worker.fetch(new Request(origin+prefix+"guides/english-for-beginners/"),env())).text();
  assert.match(home,/Pre-Starter/);
  assert.ok(course.includes(marker),prefix+" missing enrollment heading");
  assert.doesNotMatch(course,/می‌آاموزید/);
  assert.doesNotMatch(guide,/چند برابر می‌سازد|far better than cramming|WhatsApp placement check/);
  assert.match(guide,/What is your name\?/);
  assert.match(guide,/britishcouncil\.org/);
 }
 const full=await (await worker.fetch(new Request(origin+"/llms-full.txt"),env())).text();
 assert.match(full,/Completing every program is not a prerequisite/);
});

test("Guide discovery metadata matches all 23 visible guide links in every locale",async()=>{
 const ids=["english-for-beginners","english-courses-kabul","intensive-english-course","daily-english-study-plan","learn-english-online","english-grammar-practice","english-vocabulary-practice","english-pronunciation-practice","english-listening-practice","speaking-practice","why-learners-cannot-speak-english","grammar-before-speaking","how-long-to-speak-english-fluently","what-is-eap","academic-reading-writing","diploma-vs-eap-toefl","toefl-ibt-2026","everyday-english-conversation","english-job-interview","got-it-series","active-skills-for-reading","longman-academic-writing","contemporary-topics"];
 const origin="https://toeflhouse.com";
 const records=html=>[...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].flatMap(m=>[JSON.parse(m[1])].flat());
 for(const prefix of ["/","/fa/","/ps/"]){
  const hub=await worker.fetch(new Request(origin+prefix+"guides/"),env());
  assert.equal(hub.status,200);
  const html=await hub.text(),record=records(html).find(x=>x["@type"]==="CollectionPage");
  assert.equal(record.mainEntity["@type"],"ItemList");
  assert.equal(record.mainEntity.numberOfItems,ids.length);
  assert.deepEqual(record.mainEntity.itemListElement.map(x=>x.url),ids.map(id=>origin+prefix+"guides/"+id+"/"));
  assert.deepEqual(record.mainEntity.itemListElement.map(x=>x.position),ids.map((_,i)=>i+1));
  assert.equal((html.match(/class="th-guide-time"/g)||[]).length,ids.length);
  for(const id of ids){
   assert.ok(html.includes('href="'+prefix+'guides/'+id+'/"'));
   const res=await worker.fetch(new Request(origin+prefix+"guides/"+id+"/"),env());
   assert.equal(res.status,200);
   const page=await res.text(),article=records(page).find(x=>x["@type"]==="Article");
   assert.ok(Number.isInteger(article.wordCount)&&article.wordCount>0,id);
   assert.match(page,/<h1>[\s\S]*?<\/h1><span class="th-guide-meta">/);
   assert.ok(records(page).some(x=>x["@type"]==="BreadcrumbList"));
  }
 }
});

test("Response boundary protects private responses while retaining versioned static cache",async()=>{
 const origin="https://toeflhouse.com";
 const cases=[["/fa/admissions/",{}],["/ps/admissions/?program=general-english",{}],["/api/content",{}],["/missing-path",{}],["/__th/v2/site.css",{headers:{Cookie:"synthetic=1"}}],["/__th/v2/site.css",{headers:{Authorization:"Bearer synthetic"}}],["/__th/v2/site.css?arbitrary=1",{}]];
 for(const [path,init] of cases){
  const r=await worker.fetch(new Request(origin+path,init),env());
  assert.match(r.headers.get("Cache-Control")||"",/\bno-store\b/,path);
  assert.doesNotMatch(r.headers.get("Cache-Control")||"",/\b(?:public|s-maxage)\b/,path);
  assert.equal(r.headers.get("X-Content-Type-Options"),"nosniff");
  for(const h of ["CDN-Cache-Control","Cloudflare-CDN-Cache-Control","Surrogate-Control","Expires"])assert.equal(r.headers.has(h),false,path);
 }
 const html=await (await worker.fetch(new Request(origin+"/"),env())).text();
 const css=html.match(/href="(\/__th\/v2\/site\.css\?v=[a-f0-9]{12})"/)[1];
 const r=await worker.fetch(new Request(origin+css),env());
 assert.match(r.headers.get("Cache-Control"),/immutable/);
 assert.doesNotMatch(r.headers.get("Cache-Control"),/no-store/);
 const head=await worker.fetch(new Request(origin+css,{method:"HEAD"}),env());
 assert.equal(head.body,null);
});
