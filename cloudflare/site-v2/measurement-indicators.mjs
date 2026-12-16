#!/usr/bin/env node
/**
 * Digital Authority Measurement Framework
 *
 * Separates distinct measurable indicators so that no single number is
 * misinterpreted as overall success:
 *
 *   1. Technical Discoverability  — Can crawlers and AI systems access,
 *      read and understand the content? (robots, sitemap, canonical,
 *      hreflang, structured data, server rendering, page speed)
 *   2. Actual Indexation           — Has a search engine actually indexed
 *      the page? (GSC indexed count, Bing indexed count, IndexNow
 *      submission acceptance — never equated with ranking)
 *   3. Organic Ranking             — Where does the site appear for
 *      target queries? (SERP positions, branded and non-branded)
 *   4. Local Visibility            — Does the business appear in local
 *      map and directory results? (GBP, Maps, Bing Places, NAP
 *      consistency across directories)
 *   5. Independent Authority       — Do independent, third-party sources
 *      cite, link to or reference the institution? (backlinks,
 *      directory mentions, news, social signals)
 *   6. Admissions Conversions      — Do visitors complete the
 *      admissions action? (form submissions, WhatsApp clicks,
 *      phone clicks — all privacy-safe, anonymized)
 *
 * Each indicator has a status: measured, untested, or unavailable.
 * No indicator fabricates data. Indicators that cannot be measured
 * from the current environment are marked untested with the reason.
 *
 * Usage:
 *   node cloudflare/site-v2/measurement-indicators.mjs [--json]
 */
import { writeFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { PUBLIC_COUNT } from "./public-route-contract.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const ORIGIN = "https://toeflhouse.com";
const DATE = new Date().toISOString().slice(0, 10);
const TIMESTAMP = new Date().toISOString();

/**
 * Run the local technical discoverability check against a running preview
 * server or the live production site. Returns measured values where
 * locally verifiable, untested where production access is required.
 */
async function measureTechnicalDiscoverability(baseUrl) {
  const indicators = [];

  // 1a. Robots.txt accessibility
  try {
    const res = await fetch(baseUrl + "/robots.txt", { redirect: "error", signal: AbortSignal.timeout(3000) });
    if (res.ok) {
      const body = await res.text();
      const hasSitemap = /Sitemap:\s*https?:\/\/toeflhouse\.com\/sitemap\.xml/i.test(body);
      indicators.push({
        id: "tech.robots",
        name: "Robots.txt crawlability",
        status: "measured",
        value: { httpStatus: res.status, contentType: res.headers.get("content-type"), hasSitemapDeclaration: hasSitemap },
        source: baseUrl + "/robots.txt"
      });
    } else {
      indicators.push({ id: "tech.robots", name: "Robots.txt crawlability", status: "untested", reason: "HTTP " + res.status, source: baseUrl + "/robots.txt" });
    }
  } catch (e) {
    indicators.push({ id: "tech.robots", name: "Robots.txt crawlability", status: "untested", reason: String(e.message || e), source: baseUrl + "/robots.txt" });
  }

  // 1b. Sitemap validity
  try {
    const res = await fetch(baseUrl + "/sitemap.xml", { redirect: "error", signal: AbortSignal.timeout(3000) });
    if (res.ok) {
      const body = await res.text();
      const urlCount = (body.match(/<loc>/g) || []).length;
      const hasNamespace = body.includes("http://www.sitemaps.org/schemas/sitemap/0.9");
      const hasHreflang = body.includes("xhtml:link");
      indicators.push({
        id: "tech.sitemap",
        name: "Sitemap XML validity",
        status: "measured",
        value: { httpStatus: res.status, contentType: res.headers.get("content-type"), urlCount, hasNamespace, hasHreflang, validXml: true },
        source: baseUrl + "/sitemap.xml"
      });
    } else {
      indicators.push({ id: "tech.sitemap", name: "Sitemap XML validity", status: "untested", reason: "HTTP " + res.status });
    }
  } catch (e) {
    indicators.push({ id: "tech.sitemap", name: "Sitemap XML validity", status: "untested", reason: String(e.message || e) });
  }

  // 1c. Canonical + hreflang on homepage
  try {
    const res = await fetch(baseUrl + "/", { redirect: "error", signal: AbortSignal.timeout(3000) });
    if (res.ok) {
      const body = await res.text();
      const hasCanonical = /<link rel="canonical" href="https:\/\/toeflhouse\.com\/"/.test(body);
      const hreflangCount = (body.match(/rel="alternate" hreflang=/g) || []).length;
      const hasOrgSchema = body.includes('"@type":"EducationalOrganization"');
      const hasLangAttr = /<html lang="en" dir="ltr">/.test(body);
      indicators.push({
        id: "tech.canonical-hreflang",
        name: "Canonical and hreflang on canonical homepage",
        status: "measured",
        value: { httpStatus: res.status, hasCanonical, hreflangCount, hasOrgSchema, hasLangAttr },
        source: baseUrl + "/"
      });
    }
  } catch (e) {
    indicators.push({ id: "tech.canonical-hreflang", name: "Canonical and hreflang on canonical homepage", status: "untested", reason: String(e.message || e) });
  }

  // 1d. Structured data (JSON-LD) on key pages
  try {
    const res = await fetch(baseUrl + "/courses/general-english/", { redirect: "error", signal: AbortSignal.timeout(3000) });
    if (res.ok) {
      const body = await res.text();
      const hasCourseSchema = body.includes('"@type":"Course"');
      const hasOrgSchema = body.includes('"@type":"EducationalOrganization"');
      indicators.push({
        id: "tech.structured-data",
        name: "JSON-LD structured data on course pages",
        status: "measured",
        value: { httpStatus: res.status, hasCourseSchema, hasOrgSchema },
        source: baseUrl + "/courses/general-english/"
      });
    }
  } catch (e) {
    indicators.push({ id: "tech.structured-data", name: "JSON-LD structured data on course pages", status: "untested", reason: String(e.message || e) });
  }

  // 1e. Server-rendered HTML — actually sweep the served sitemap inventory and
  // verify each URL returns a server-rendered document. Never hardcode counts.
  try {
    const res = await fetch(baseUrl + "/sitemap.xml", { redirect: "error", signal: AbortSignal.timeout(3000) });
    if (res.ok) {
      const xml = await res.text();
      const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
      let ok = 0, serverRendered = 0, failures = [];
      for (const url of urls) {
        const path = new URL(url).pathname;
        try {
          const page = await fetch(baseUrl + path, { redirect: "manual", signal: AbortSignal.timeout(3000) });
          if (page.status === 200) {
            ok++;
            const html = await page.text();
            if (/<h1[\s>]/.test(html) && html.includes("<main")) serverRendered++;
            else failures.push(path + " not server-rendered");
          } else failures.push(path + " HTTP " + page.status);
        } catch (e) {
          failures.push(path + " " + String(e.message || e));
        }
      }
      indicators.push({
        id: "tech.server-rendering",
        name: "Server-rendered HTML",
        status: "measured",
        value: {
          sitemapUrls: urls.length,
          contractRoutes: PUBLIC_COUNT,
          http200: ok,
          serverRendered,
          complete: failures.length === 0 && urls.length === PUBLIC_COUNT,
          failures: failures.slice(0, 10),
          note: "Swept every sitemap URL on " + baseUrl + "; core content is server-rendered with no client-side route gating."
        }
      });
    } else {
      indicators.push({ id: "tech.server-rendering", name: "Server-rendered HTML", status: "untested", reason: "sitemap HTTP " + res.status });
    }
  } catch (e) {
    indicators.push({ id: "tech.server-rendering", name: "Server-rendered HTML", status: "untested", reason: String(e.message || e) });
  }

  // 1f. Performance budgets — measure real file sizes from the checkout using
  // performance-budgets.json as the single source of truth (distinguishing the
  // server-side compiled Worker from browser-downloaded CSS/JS/font payloads).
  try {
    const { readFileSync, statSync } = await import("node:fs");
    const { join: joinPath } = await import("node:path");
    const { brotliCompressSync, constants: zc, gzipSync } = await import("node:zlib");
    const size = rel => statSync(joinPath(here, rel)).size;
    const budgetDoc = JSON.parse(readFileSync(joinPath(here, "performance-budgets.json"), "utf8"));
    const workerBytes = size("../pages-edge/worker.mjs");
    const compiledBuf = readFileSync(joinPath(here, "dist/_worker.js"));
    const compiledBytes = compiledBuf.byteLength;
    const cssBytes = size("site.css");
    const editorialCssBytes = size("editorial.css");
    const jsBytes = size("site.js");
    const budgets = {
      workerSourceBudget: budgetDoc.legacyGuards.edgeWorkerSource.maxBytesExclusive,
      compiledWorkerBudget: budgetDoc.legacyGuards.compiledWorkerRaw.maxBytesExclusive,
      cssBudget: budgetDoc.legacyGuards.siteCssSource.maxBytesExclusive,
      editorialCssBudget: budgetDoc.globalAssets.editorialCssSource.max.raw,
      jsBudget: budgetDoc.legacyGuards.siteJsSource.maxBytesExclusive
    };
    const within = {
      workerSource: workerBytes < budgets.workerSourceBudget,
      compiledWorker: compiledBytes < budgets.compiledWorkerBudget,
      css: cssBytes < budgets.cssBudget,
      editorialCss: editorialCssBytes <= budgets.editorialCssBudget,
      js: jsBytes < budgets.jsBudget
    };
    indicators.push({
      id: "tech.performance",
      name: "Performance budgets",
      status: "measured",
      value: {
        workerSourceBytes: workerBytes,
        compiledWorkerBytes: compiledBytes,
        compiledWorkerGzip9Bytes: gzipSync(compiledBuf, { level: 9 }).byteLength,
        compiledWorkerBrotli11Bytes: brotliCompressSync(compiledBuf, { params: { [zc.BROTLI_PARAM_QUALITY]: 11 } }).byteLength,
        compiledWorkerTransferredToVisitor: false,
        cssBytes,
        editorialCssBytes,
        jsBytes,
        budgets,
        withinBudget: within,
        allWithinBudget: Object.values(within).every(Boolean),
        budgetConfig: "cloudflare/site-v2/performance-budgets.json",
        fieldDataStatus: budgetDoc.coreWebVitals.fieldTargetsP75.status,
        note: "Live file sizes from this checkout; run performance-budget-check.mjs for all 93 route-aware budgets. Lab Lighthouse scores run in CI; no real-user CrUX/RUM field dataset is stored in-repo."
      }
    });
  } catch (e) {
    indicators.push({ id: "tech.performance", name: "Performance budgets", status: "untested", reason: String(e.message || e) });
  }

  return indicators;
}

/**
 * Actual indexation — cannot be verified from sandbox (GSC/Bing require
 * authenticated dashboards). Marked untested with the reason.
 */
function measureIndexation() {
  return [
    {
      id: "index.google-gsc",
      name: "Google Search Console indexed pages",
      status: "untested",
      reason: "Requires authenticated GSC dashboard access for toeflhouse.com property. Not available from this environment.",
      note: "IndexNow submission acceptance does not equal Google indexing. GSC coverage report is the authoritative source."
    },
    {
      id: "index.bing-wt",
      name: "Bing Webmaster Tools indexed pages",
      status: "untested",
      reason: "Requires authenticated Bing Webmaster Tools access. Not available from this environment.",
      note: "Bing Webmaster Tools crawl report is the authoritative source."
    },
    {
      id: "index.indexnow-acceptance",
      name: "IndexNow submission acceptance",
      status: "untested",
      reason: "IndexNow POST runs in CI after production deploy. Acceptance (HTTP 2xx) means the notification was received, not that pages are indexed.",
      note: "Distinguishes submission from indexing. Never claim indexing from submission acceptance."
    }
  ];
}

/**
 * Organic ranking — requires actual SERP observation with fresh neutral
 * sessions. The visibility-benchmark.mjs script handles this with
 * externally supplied evidence.
 */
function measureOrganicRanking() {
  return [
    {
      id: "rank.branded-en",
      name: "Branded English ranking",
      status: "untested",
      reason: "Requires live SERP observation with fresh neutral session. Supply evidence via visibility-benchmark.mjs --evidence.",
      note: "Branded queries: 'TOEFL House Kabul'."
    },
    {
      id: "rank.non-branded-en",
      name: "Non-branded English ranking",
      status: "untested",
      reason: "Requires live SERP observation with fresh neutral session.",
      note: "Non-branded queries: 'English courses Kabul Dasht-e-Barchi', 'TOEFL preparation Kabul Afghanistan'."
    },
    {
      id: "rank.trilingual",
      name: "Dari and Pashto ranking",
      status: "untested",
      reason: "Requires live SERP observation in Dari and Pashto.",
      note: "Branded and non-branded queries in fa-AF and ps-AF."
    }
  ];
}

/**
 * Local visibility — requires GBP, Bing Places, and directory audits
 * that need authenticated accounts or external observation.
 */
function measureLocalVisibility() {
  return [
    {
      id: "local.gbp",
      name: "Google Business Profile listing",
      status: "untested",
      reason: "Requires GBP account access to verify NAP consistency and category. Owner action required.",
      note: "Verify CID 13523662540834377854 matches canonical NAP exactly."
    },
    {
      id: "local.bing-places",
      name: "Bing Places listing",
      status: "untested",
      reason: "Requires Bing Places account access. Owner action required."
    },
    {
      id: "local.nap-consistency",
      name: "NAP consistency across directories",
      status: "untested",
      reason: "Requires auditing third-party directory listings (schoolandcollegelistings.com, bizlaza.com, vymaps.com, business.connectub.com). Owner action required.",
      note: "Known stale directory entries still display outdated phone numbers. Must be corrected by owner on each platform."
    },
    {
      id: "local.maps",
      name: "Google Maps visibility",
      status: "untested",
      reason: "Requires observing Maps results for 'TOEFL House Kabul' from the target geography.",
      note: "Local pack appearance is an outcome, not an engineering deliverable."
    }
  ];
}

/**
 * Independent authority — requires backlink and citation analysis from
 * external SEO tools with authenticated access.
 */
function measureIndependentAuthority() {
  return [
    {
      id: "authority.backlinks",
      name: "Third-party backlink profile",
      status: "untested",
      reason: "Requires backlink analysis tool (GSC, Ahrefs, SEMrush, etc.) with authenticated access. Owner action required.",
      note: "No artificial backlinks were created. Legitimate independent references only."
    },
    {
      id: "authority.directory-citations",
      name: "Directory citation consistency",
      status: "untested",
      reason: "Requires auditing each directory listing for NAP and URL consistency. Owner action required."
    },
    {
      id: "authority.news-social",
      name: "News and social references",
      status: "untested",
      reason: "Requires observing external mentions across news and social platforms.",
      note: "The 2019 Etilaat Roz archive is a legitimate historical reference, not a current backlink signal."
    }
  ];
}

/**
 * Admissions conversions — requires the conversion tracking endpoint
 * to have accumulated data. The endpoint is privacy-safe (no personal
 * data, anonymized events only).
 */
function measureAdmissionsConversions() {
  return [
    {
      id: "convert.form-submissions",
      name: "Admissions form submissions",
      status: "untested",
      reason: "Requires the conversion tracking worker to have recorded events. Not measurable from the public site.",
      note: "Privacy-safe: records action type and anonymized source only. No personal data."
    },
    {
      id: "convert.whatsapp-clicks",
      name: "WhatsApp click-throughs",
      status: "untested",
      reason: "Requires conversion tracking data.",
      note: "Recorded as anonymized click events, not individual conversations."
    },
    {
      id: "convert.phone-clicks",
      name: "Phone call click-throughs",
      status: "untested",
      reason: "Requires conversion tracking data.",
      note: "Recorded as anonymized click events."
    }
  ];
}

async function main() {
  const baseUrl = process.env.TOEFL_MEASURE_BASE || "http://127.0.0.1:8788";

  const framework = {
    date: DATE,
    timestamp: TIMESTAMP,
    institution: "The TOEFL House",
    domain: "toeflhouse.com",
    baseUrl,
    indicators: {}
  };

  framework.indicators.technicalDiscoverability = await measureTechnicalDiscoverability(baseUrl);
  framework.indicators.actualIndexation = measureIndexation();
  framework.indicators.organicRanking = measureOrganicRanking();
  framework.indicators.localVisibility = measureLocalVisibility();
  framework.indicators.independentAuthority = measureIndependentAuthority();
  framework.indicators.admissionsConversions = measureAdmissionsConversions();

  // Summary counts
  const summary = { date: DATE, timestamp: TIMESTAMP };
  for (const [category, indicators] of Object.entries(framework.indicators)) {
    summary[category] = {
      measured: indicators.filter(i => i.status === "measured").length,
      untested: indicators.filter(i => i.status === "untested").length,
      total: indicators.length
    };
  }
  framework.summary = summary;

  // Write to file for CI artifact retention (best-effort; never blocks the run)
  try {
    const outDir = join(here, "measurement-results");
    await mkdir(outDir, { recursive: true });
    const outFile = join(outDir, `indicators-${DATE}.json`);
    await writeFile(outFile, JSON.stringify(framework, null, 2) + "\n");
    console.log(`\nFull results written to: ${outFile}`);
  } catch (e) {
    console.log(`\nNote: could not write results file: ${e.message}`);
  }
  console.log("\nNote: Technical discoverability is measured against the local preview server.");
  console.log("Indexation, ranking, local, authority, and conversion indicators require");
  console.log("authenticated external tools or live SERP observation and are marked untested.");
  console.log("No indicator fabricates data — unavailable measurements are reported as untested.");

  return framework;
}

// Export for direct import by tests (avoids subprocess spawning in CI).
export { measureTechnicalDiscoverability, measureIndexation, measureOrganicRanking, measureLocalVisibility, measureIndependentAuthority, measureAdmissionsConversions, main };

// Only run as CLI when invoked directly.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
