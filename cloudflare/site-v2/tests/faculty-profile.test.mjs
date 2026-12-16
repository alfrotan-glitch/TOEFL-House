import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import worker from "../dist/_worker.js";
import { PUBLIC_COUNT, PUBLIC_FACULTY, PUBLIC_PATHS } from "../public-route-contract.mjs";

const ORIGIN = "https://toeflhouse.com";
const PREVIEW = "https://preview.toeflhouse.pages.dev";
const SLUG = "mohammad-zia-jubran-arifi";
const faculty = JSON.parse(await readFile(new URL("../content/faculty.json", import.meta.url), "utf8"));
const record = faculty.find((p) => p.id === SLUG);

function makeEnv() {
  return {
    CAMPUS_ASSETS: { async fetch() { return new Response(null, { status: 404 }); } },
    LEGACY_CMS: { async fetch() { return new Response("stub", { status: 200, headers: { "X-Robots-Tag": "noindex" } }); } }
  };
}

function decodeHtml(s) {
  return s
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'");
}

function stripTags(html) {
  return decodeHtml(html.replace(/<[^>]+>/g, ""));
}

const LOCALES = [
  { key: "en", prefix: "/", lang: "en", dir: "ltr", ogLocale: "en_US", surname: "Arifi", surnameEnd: 0x0069 },
  { key: "fa", prefix: "/fa/", lang: "fa-AF", dir: "rtl", ogLocale: "fa_AF", surname: "عارفی", surnameEnd: 0x06cc },
  { key: "ps", prefix: "/ps/", lang: "ps-AF", dir: "rtl", ogLocale: "ps_AF", surname: "عارفي", surnameEnd: 0x064a }
];

test("faculty route contract includes Mohammad Zia Jubran (Arifi) and totals 96 canonical routes", () => {
  assert.ok(record && record.approved === true);
  assert.ok(PUBLIC_FACULTY.includes(SLUG));
  assert.equal(PUBLIC_COUNT, 96);
  for (const { prefix } of LOCALES) {
    assert.ok(PUBLIC_PATHS.includes(`${prefix}faculty/${SLUG}/`), `Missing ${prefix}faculty/${SLUG}/`);
  }
});

test("trilingual instructor profile pages render verbatim approved content, bidi isolation, SEO metadata, and JSON-LD", async () => {
  assert.ok(record);
  for (const loc of LOCALES) {
    const info = record.locales[loc.key];
    const path = `${loc.prefix}faculty/${SLUG}/`;
    const url = ORIGIN + path;

    // Exact surname Unicode codepoint check (Dari U+06CC vs Pashto U+064A)
    const paren = info.name.match(/\(([^)]+)\)/)?.[1];
    assert.equal(paren, loc.surname, `${loc.key} surname mismatch`);
    assert.equal(paren.codePointAt(paren.length - 1), loc.surnameEnd, `${loc.key} final char codepoint mismatch`);
    if (loc.key === "fa") assert.ok(!info.name.includes("عارفي"), "Dari must not use Pashto عارفي");
    if (loc.key === "ps") assert.ok(!info.name.includes("عارفی"), "Pashto must not use Dari عارفی");

    // GET & HEAD succeed; POST returns 405
    const res = await worker.fetch(new Request(url), makeEnv());
    assert.equal(res.status, 200, path);
    assert.equal(res.headers.get("Content-Language"), loc.lang);
    assert.equal(res.headers.get("X-Robots-Tag"), null);
    const html = await res.text();

    const headRes = await worker.fetch(new Request(url, { method: "HEAD" }), makeEnv());
    assert.equal(headRes.status, 200);
    assert.equal(await headRes.text(), "");

    const postRes = await worker.fetch(new Request(url, { method: "POST" }), makeEnv());
    assert.equal(postRes.status, 405);

    // Directionality and language attributes
    assert.match(html, new RegExp(`<html lang="${loc.lang}" dir="${loc.dir}">`));
    if (loc.key !== "en") {
      assert.match(html, /<link rel="preload" href="\/__th\/v2\/font\/vazirmatn-33\.003\.woff2" as="font" type="font\/woff2" crossorigin>/);
    }

    // Exact <title> and 150-160 char <meta name="description"> derived verbatim from Short Bio
    const expectedTitle = `${info.name} — ${info.role} | TOEFL House`;
    const title = decodeHtml(html.match(/<title>([^<]+)<\/title>/)?.[1] || "");
    assert.equal(title, expectedTitle, `${loc.key} title mismatch`);

    const desc = decodeHtml(html.match(/<meta name="description" content="([^"]+)"/)?.[1] || "");
    assert.ok(desc.length >= 150 && desc.length <= 160, `${loc.key} meta description length ${desc.length} not in 150..160: ${desc}`);
    const shortJoined = info.shortBio.join(" ").replace(/\s+/g, " ").trim();
    assert.ok(shortJoined.startsWith(desc.replace(/…$/, "")), `${loc.key} meta description not derived verbatim from Short Bio`);

    // Canonical, Open Graph (og:type=profile), and reciprocal hreflang
    assert.ok(html.includes(`<link rel="canonical" href="${url}">`));
    assert.ok(html.includes('<meta property="og:type" content="profile">'));
    assert.ok(html.includes(`<meta property="og:locale" content="${loc.ogLocale}">`));
    assert.ok(html.includes(`<meta property="og:url" content="${url}">`));
    assert.equal(decodeHtml(html.match(/<meta property="og:title" content="([^"]+)"/)?.[1] || ""), expectedTitle);
    assert.equal(decodeHtml(html.match(/<meta property="og:description" content="([^"]+)"/)?.[1] || ""), desc);
    for (const [tag, pfx] of [["en", "/"], ["fa-AF", "/fa/"], ["ps-AF", "/ps/"], ["x-default", "/"]]) {
      assert.ok(html.includes(`<link rel="alternate" hreflang="${tag}" href="${ORIGIN}${pfx}faculty/${SLUG}/">`), `${loc.key} missing hreflang ${tag}`);
    }

    // Language switcher links toggle seamlessly across all 3 localized URLs
    const switcher = html.match(/<div class="language-links"[^>]*>([\s\S]*?)<\/div>/)?.[1] || "";
    for (const alt of LOCALES) {
      assert.ok(switcher.includes(`href="${alt.prefix}faculty/${SLUG}/"`), `${loc.key} switcher missing ${alt.key}`);
    }
    assert.match(switcher, new RegExp(`href="${loc.prefix.replaceAll("/", "\\/")}faculty\\/${SLUG}\\/" aria-current="page"`));

    // Active Faculty nav section
    assert.ok(html.includes(`href="${loc.prefix}faculty/" class="nav-section-active"`));

    // Header block: single <h1>, role, TOEFL House in Latin script, neutral inline SVG avatar (no <img> headshot)
    const h1s = [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)];
    assert.equal(h1s.length, 1);
    assert.equal(stripTags(h1s[0][1]), info.name);
    const hero = html.match(/<section class="guide-hero faculty-hero">([\s\S]*?)<\/section>/)?.[1] || "";
    assert.ok(hero.includes("TOEFL House"));
    assert.ok(hero.includes('class="faculty-avatar"'));
    assert.ok(!/<img\b/i.test(hero), "No unverified portrait <img> may appear in profile hero");
    const heroRole = hero.match(/<p class="faculty-hero-role">([\s\S]*?)<\/p>/)?.[1] || "";
    assert.equal(stripTags(heroRole), info.role);

    // Main body: exact 5 verbatim Full Profile paragraphs (zero truncation or editorial rewriting)
    const article = html.match(/<article class="growth-article faculty-bio">([\s\S]*?)<\/article>/)?.[1] || "";
    const renderedParas = [...article.matchAll(/<p>([\s\S]*?)<\/p>/g)].map((m) => m[1]);
    assert.equal(renderedParas.length, info.fullProfile.length, `${loc.key} paragraph count mismatch`);
    renderedParas.forEach((rawP, idx) => {
      assert.equal(stripTags(rawP), info.fullProfile[idx], `${loc.key} paragraph ${idx + 1} altered`);
      if (loc.key !== "en") {
        if (info.fullProfile[idx].includes("TOEFL House")) {
          assert.ok(rawP.includes('<bdi lang="en" dir="ltr">TOEFL House</bdi>'), `${loc.key} missing bidi isolation for TOEFL House`);
        }
        if (info.fullProfile[idx].includes("AUAF")) {
          assert.ok(rawP.includes('<bdi lang="en" dir="ltr">AUAF</bdi>'), `${loc.key} missing bidi isolation for AUAF`);
        }
      }
    });

    // CTA section: exact localized labels, valid internal targets, no dead '#' links
    const ctaSection = html.match(/<section class="faculty-cta"[^>]*>([\s\S]*?)<\/section>/)?.[1] || "";
    const ctaLinks = [...ctaSection.matchAll(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => [m[1], stripTags(m[2]).replace(/\s*↗\s*$/, "").trim()]);
    assert.deepEqual(ctaLinks, [
      [`${loc.prefix}courses/toefl-preparation/`, info.cta.courses],
      [`${loc.prefix}admissions/?program=toefl-preparation`, info.cta.consultation],
      ["#contact", info.cta.contact]
    ]);
    assert.ok(html.includes('<footer class="footer" id="contact">'));
    assert.ok(!/<a [^>]*href="#"/.test(html), `${loc.key} contains dead '#' link`);

    // No personal email, phone, or unverified claims inside <main>
    const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1] || "";
    assert.ok(!/@/.test(stripTags(main)), `${loc.key} <main> must not expose an email address`);
    assert.ok(!/tel:|wa\.me/i.test(main), `${loc.key} <main> must not invent personal contact links`);

    // Valid JSON-LD: ProfilePage + Person + BreadcrumbList (only verified facts)
    const nodes = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap((m) => JSON.parse(m[1]));
    const profilePage = nodes.find((n) => n["@type"] === "ProfilePage");
    const person = nodes.find((n) => n["@type"] === "Person");
    const crumb = nodes.find((n) => n["@type"] === "BreadcrumbList");
    assert.ok(profilePage && person && crumb, `${loc.key} missing required schema nodes`);
    assert.equal(profilePage["@id"], `${url}#webpage`);
    assert.equal(profilePage.mainEntity["@id"], `${url}#person`);
    assert.equal(profilePage.inLanguage, loc.lang);
    assert.equal(person["@id"], `${url}#person`);
    assert.equal(person.name, info.name);
    assert.equal(person.jobTitle, info.role);
    assert.equal(person.description, shortJoined);
    assert.equal(person.worksFor["@type"], "EducationalOrganization");
    assert.equal(person.worksFor.name, "TOEFL House");
    assert.deepEqual(person.affiliation, { "@type": "CollegeOrUniversity", name: "American University of Afghanistan (AUAF)" });
    assert.equal(person.alumniOf, undefined, "Current senior must use affiliation, not alumniOf");
    assert.equal(person.image, undefined, "Do not emit Person.image without an approved portrait");
    assert.equal(person.sameAs, undefined, "Do not fabricate sameAs links");
    assert.equal(person.email, undefined);
    assert.equal(person.telephone, undefined);
    assert.deepEqual(person.knowsAbout, [
      "TOEFL Preparation",
      "English Language Instruction",
      "Academic Writing",
      "Women's Economic Empowerment",
      "Entrepreneurship",
      "Education",
      "Social Development"
    ]);
    assert.equal(crumb.itemListElement.length, 3);
    assert.equal(crumb.itemListElement[1].item, `${ORIGIN}${loc.prefix}faculty/`);
    assert.equal(crumb.itemListElement[2].item, url);

    // Preview host is noindex
    const prev = await worker.fetch(new Request(PREVIEW + path), makeEnv());
    assert.equal(prev.status, 200);
    assert.match(prev.headers.get("X-Robots-Tag") || "", /noindex/);
  }
});

test("faculty hub renders verbatim Short Bio summary card linking to full profile, and unknown slug returns 404", async () => {
  for (const loc of LOCALES) {
    const info = record.locales[loc.key];
    const hub = await (await worker.fetch(new Request(`${ORIGIN}${loc.prefix}faculty/`), makeEnv())).text();
    assert.ok(hub.includes('id="faculty-directory"'));
    assert.ok(hub.includes(`href="${loc.prefix}faculty/${SLUG}/"`));
    const card = hub.match(/<article class="faculty-profile">([\s\S]*?)<\/article>/)?.[1] || "";
    const summaries = [...card.matchAll(/<p class="faculty-summary">([\s\S]*?)<\/p>/g)].map((m) => stripTags(m[1]));
    assert.deepEqual(summaries, info.shortBio, `${loc.key} hub Short Bio mismatch`);
    if (loc.key !== "en") {
      assert.ok(card.includes('<bdi lang="en" dir="ltr">TOEFL House</bdi>'));
      assert.ok(card.includes('<bdi lang="en" dir="ltr">AUAF</bdi>'));
    }

    const missing = await worker.fetch(new Request(`${ORIGIN}${loc.prefix}faculty/nonexistent-instructor/`), makeEnv());
    assert.equal(missing.status, 404);

    const slashless = await worker.fetch(new Request(`${ORIGIN}${loc.prefix}faculty/${SLUG}`), makeEnv());
    assert.equal(slashless.status, 301);
    assert.equal(slashless.headers.get("Location"), `${ORIGIN}${loc.prefix}faculty/${SLUG}/`);
  }

  const smXml = await (await worker.fetch(new Request(`${ORIGIN}/sitemap.xml`), makeEnv())).text();
  const smTxt = await (await worker.fetch(new Request(`${ORIGIN}/sitemap.txt`), makeEnv())).text();
  const llmsFull = await (await worker.fetch(new Request(`${ORIGIN}/llms-full.txt`), makeEnv())).text();
  for (const p of [
    "/faculty/", "/fa/faculty/", "/ps/faculty/",
    `/faculty/${SLUG}/`, `/fa/faculty/${SLUG}/`, `/ps/faculty/${SLUG}/`
  ]) {
    assert.ok(smXml.includes(`<loc>${ORIGIN}${p}</loc><lastmod>2026-12-16</lastmod>`), `sitemap.xml missing reviewed 2026-12-16 lastmod for ${p}`);
    assert.ok(smTxt.includes(`${ORIGIN}${p}\n`), `sitemap.txt missing ${p}`);
    assert.ok(llmsFull.includes(`${ORIGIN}${p}`), `llms-full.txt missing ${p}`);
  }
});
