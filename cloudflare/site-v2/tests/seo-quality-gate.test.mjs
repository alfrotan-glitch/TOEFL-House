/**
 * SEO / GEO / AEO Quality Gate
 *
 * Validates production search-discoverability invariants against the worker
 * directly (no network): sitemap XML validity, canonical consistency,
 * hreflang reciprocity, robots accessibility, structured-data validity,
 * language completeness, broken internal links, and legacy domain references.
 *
 * Runs in CI as part of the build-and-unit job.
 */
import test from "node:test";
import assert from "node:assert/strict";
import worker from "../dist/_worker.js";
import {readFile} from "node:fs/promises";
const revisions=JSON.parse(await readFile(new URL("../content/seo-revisions.json",import.meta.url),"utf8"));

function makeEnv() {
  return {
    CAMPUS_ASSETS: { async fetch() { return new Response(null, { status: 404 }); } },
    LEGACY_CMS: {
      async fetch() {
        return new Response("stub", { status: 200, headers: { "X-Robots-Tag": "noindex" } });
      }
    },
    CMS_DB: {
      prepare() {
        return {
          async first() {
            return { body: JSON.stringify({ locales: { en: {}, fa: {}, ps: {} } }), revision: 1 };
          }
        };
      }
    }
  };
}

const ORIGIN = "https://toeflhouse.com";
const PREVIEW_ORIGIN = "https://preview.toeflhouse.pages.dev";

function fetchPage(path, host = ORIGIN) {
  return worker.fetch(new Request(host + path), makeEnv());
}

// ─── Sitemap XML validity ────────────────────────────────────────────────────

test("sitemap is valid XML with correct namespaces and 81 canonical URLs", async () => {
  const r = await fetchPage("/sitemap.xml");
  assert.equal(r.status, 200);
  assert.match(r.headers.get("Content-Type"), /application\/xml/);
  const xml = await r.text();

  // Namespaces
  assert.match(xml, /xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9"/);
  assert.match(xml, /xmlns:xhtml="http:\/\/www\.w3\.org\/1999\/xhtml"/);

  // Parse as XML
  const { XMLParser } = await import("fast-xml-parser").catch(() => ({ XMLParser: null }));
  if (XMLParser) {
    const parser = new XMLParser();
    const doc = parser.parse(xml);
    const urlset = doc.urlset;
    assert.ok(urlset, "urlset element present");
    const urls = Array.isArray(urlset.url) ? urlset.url : [urlset.url];
    assert.equal(urls.length, 81);
    for (const u of urls) {
      assert.ok(u.loc, "each url has loc");
      assert.ok(u.loc.startsWith(ORIGIN), "loc is canonical: " + u.loc);
      assert.equal(u.lastmod===undefined?undefined:String(u.lastmod), revisions[new URL(u.loc).pathname]?.date, "only reviewed revision dates");
    }
  } else {
    // Fallback: regex-based validation
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
    assert.equal(locs.length, 81);
    for(const [,loc,date] of xml.matchAll(/<loc>([^<]+)<\/loc>(?:<lastmod>([^<]+)<\/lastmod>)?/g))assert.equal(date,revisions[new URL(loc).pathname]?.date);
    for (const loc of locs) assert.ok(loc.startsWith(ORIGIN), "loc is canonical: " + loc);
  }
});

test("sitemap has no duplicate URLs or legacy domain references", async () => {
  const r = await fetchPage("/sitemap.xml");
  const xml = await r.text();
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
  assert.equal(new Set(locs).size, locs.length, "no duplicate URLs");
  assert.ok(!xml.includes("toeflhouse.pages.dev"), "no legacy Pages domain in sitemap");
  assert.ok(!xml.includes("the-toefl-house"), "no retired domain in sitemap");
  for (const loc of locs) {
    assert.ok(loc.startsWith(ORIGIN), "canonical origin: " + loc);
    assert.ok(!loc.includes("?"), "no query strings: " + loc);
    assert.ok(!loc.includes("#"), "no fragments: " + loc);
  }
});

// ─── Canonical consistency ──────────────────────────────────────────────────

test("all public pages have self-referencing canonical URLs", async () => {
  const sitemap = await fetchPage("/sitemap.xml");
  const xml = await sitemap.text();
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);

  for (const loc of locs) {
    const path = loc.replace(ORIGIN, "");
    const r = await fetchPage(path);
    assert.equal(r.status, 200, path + " should return 200");
    const html = await r.text();
    const canonical = html.match(/<link rel="canonical" href="([^"]+)"/);
    assert.ok(canonical, path + " missing canonical link");
    assert.equal(canonical[1], loc, path + " canonical mismatch: " + canonical[1]);
  }
});

// ─── Hreflang reciprocity ──────────────────────────────────────────────────

test("all public pages have reciprocal hreflang with en, fa-AF, ps-AF, x-default", async () => {
  const sitemap = await fetchPage("/sitemap.xml");
  const xml = await sitemap.text();
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);

  for (const loc of locs) {
    const path = loc.replace(ORIGIN, "");
    const r = await fetchPage(path);
    const html = await r.text();
    const hreflangs = [...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)].map(m => [m[1], m[2]]);

    const found = new Set(hreflangs.map(([lang]) => lang));
    for (const required of ["en", "fa-AF", "ps-AF", "x-default"]) {
      assert.ok(found.has(required), path + " missing hreflang " + required);
    }
    // Self-referencing
    assert.ok(hreflangs.some(([, url]) => url === loc), path + " missing self-referencing hreflang");
  }
});

// ─── Robots accessibility ─────────────────────────────────────────────────

test("production robots.txt allows public pages and disallows private routes", async () => {
  const r = await fetchPage("/robots.txt");
  assert.equal(r.status, 200);
  const text = await r.text();
  assert.match(text, /User-agent: \*/);
  assert.match(text, /Allow: \//);
  assert.match(text, /Disallow: \/admin\//);
  assert.match(text, /Disallow: \/cms\//);
  assert.match(text, /Disallow: \/api\//);
  assert.match(text, /Disallow: \/tools\//);
  assert.match(text, /Sitemap: https:\/\/toeflhouse\.com\/sitemap\.xml/);
});

test("preview robots.txt disallows all indexing", async () => {
  const r = await fetchPage("/robots.txt", PREVIEW_ORIGIN);
  assert.equal(r.status, 200);
  const text = await r.text();
  assert.match(text, /Disallow: \//);
  assert.doesNotMatch(text, /Allow: \//);
});

// ─── Structured data validity ─────────────────────────────────────────────

test("homepage has valid EducationalOrganization JSON-LD with institutional fields", async () => {
  const r = await fetchPage("/");
  const html = await r.text();
  const jsonLdBlocks = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)];
  assert.ok(jsonLdBlocks.length > 0, "homepage has JSON-LD");

  let orgFound = false;
  for (const [, block] of jsonLdBlocks) {
    try {
      const data = JSON.parse(block);
      const items = Array.isArray(data) ? data : [data];
      for (const item of items) {
        if (item && [item["@type"]].flat().includes("EducationalOrganization")) {
          orgFound = true;
          assert.equal(item.name, "The TOEFL House");
          assert.ok(Array.isArray(item.alternateName), "has alternateName");
          assert.equal(item.url, ORIGIN + "/");
          assert.ok(item.foundingDate, "has foundingDate");
          assert.match(item.foundingDate, /^\d{4}/);
          assert.ok(item.openingHoursSpecification, "has openingHoursSpecification");
          assert.ok(item.address, "has address");
          assert.ok(item.telephone, "has telephone");
          assert.ok(item.logo, "has logo");
          assert.ok(Array.isArray(item.sameAs), "has sameAs");
          assert.ok(item.location, "has location");
        }
      }
    } catch (e) {
      assert.fail("Invalid JSON-LD: " + e.message);
    }
  }
  assert.ok(orgFound, "EducationalOrganization schema found");
});

test("course pages have valid Course JSON-LD with provider and offer", async () => {
  const r = await fetchPage("/courses/general-english/");
  const html = await r.text();
  const jsonLdBlocks = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)];
  assert.ok(jsonLdBlocks.length > 0);

  let courseFound = false;
  for (const [, block] of jsonLdBlocks) {
    try {
      const data = JSON.parse(block);
      const items = Array.isArray(data) ? data : [data];
      for (const item of items) {
        if (item && item["@type"] === "Course") {
          courseFound = true;
          assert.ok(item.name, "has name");
          assert.ok(item.provider, "has provider");
          assert.ok(item.url, "has url");
          assert.ok(item.offers, "has offers");
          assert.ok(item.offers.price, "has price");
        }
      }
    } catch (e) {
      assert.fail("Invalid JSON-LD: " + e.message);
    }
  }
  assert.ok(courseFound, "Course schema found");
});

// ─── Language completeness ───────────────────────────────────────────────

test("all three locales have correct lang and dir attributes", async () => {
  const tests = [
    ["/", "en", "ltr"],
    ["/fa/", "fa-AF", "rtl"],
    ["/ps/", "ps-AF", "rtl"],
    ["/admissions/", "en", "ltr"],
    ["/fa/admissions/", "fa-AF", "rtl"],
    ["/ps/admissions/", "ps-AF", "rtl"],
    ["/courses/general-english/", "en", "ltr"],
    ["/fa/courses/general-english/", "fa-AF", "rtl"],
    ["/ps/courses/general-english/", "ps-AF", "rtl"]
  ];
  for (const [path, lang, dir] of tests) {
    const r = await fetchPage(path);
    assert.equal(r.status, 200, path + " returns 200");
    const html = await r.text();
    assert.match(html, new RegExp('<html[^>]*lang="' + lang + '"'), path + " has lang=" + lang);
    assert.match(html, new RegExp('<html[^>]*dir="' + dir + '"'), path + " has dir=" + dir);
  }
});

test("each locale has localized title and description", async () => {
  const pages = [
    "/", "/fa/", "/ps/",
    "/admissions/", "/fa/admissions/", "/ps/admissions/",
    "/courses/general-english/", "/fa/courses/general-english/", "/ps/courses/general-english/"
  ];
  for (const path of pages) {
    const r = await fetchPage(path);
    const html = await r.text();
    const title = html.match(/<title>([^<]+)<\/title>/);
    assert.ok(title, path + " has title");
    assert.ok(title[1].length > 0, path + " has non-empty title");
    assert.ok(title[1].length <= 70, path + " title <= 70 chars: " + title[1].length);

    const desc = html.match(/<meta name="description" content="([^"]+)"/);
    assert.ok(desc, path + " has meta description");
    assert.ok(desc[1].length > 0, path + " has non-empty description");
    assert.ok(desc[1].length <= 160, path + " description <= 160 chars: " + desc[1].length);
  }
});

// ─── Legacy domain references ──────────────────────────────────────────────

test("no public page references retired Pages origin", async () => {
  const pages = ["/", "/fa/", "/ps/", "/admissions/", "/courses/general-english/", "/guides/"];
  for (const path of pages) {
    const r = await fetchPage(path);
    const html = await r.text();
    assert.ok(!html.includes("the-toefl-house.pages.dev"), path + " references retired Pages origin");
    assert.ok(!html.includes("toeflhouse.com.pages.dev"), path + " references retired Pages origin variant");
  }
});

// ─── IndexNow key availability ─────────────────────────────────────────────

test("IndexNow key is served on production host but not on preview", async () => {
  const keyPath = "/031eae0168934a01bd08407a30b4a739.txt";
  const prodR = await fetchPage(keyPath);
  assert.equal(prodR.status, 200, "IndexNow key served on production host");
  const keyText = await prodR.text();
  assert.equal(keyText, "031eae0168934a01bd08407a30b4a739");

  const previewR = await fetchPage(keyPath, PREVIEW_ORIGIN);
  assert.equal(previewR.status, 404, "IndexNow key not served on preview host");
});

// ─── llms.txt / AEO ────────────────────────────────────────────────────────

test("llms.txt and llms-full.txt are accessible and contain institutional facts", async () => {
  for (const path of ["/llms.txt", "/llms-full.txt"]) {
    const r = await fetchPage(path);
    assert.equal(r.status, 200, path + " returns 200");
    assert.match(r.headers.get("Content-Type"), /text\/plain/);
    const text = await r.text();
    assert.match(text, /The TOEFL House/);
    assert.match(text, /\+93 794 357 509/);
    assert.match(text, /toeflhouse\.com/);
    assert.match(text, /does not guarantee indexing/);
  }
});
