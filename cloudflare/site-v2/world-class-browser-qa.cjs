/**
 * Full-Site Real-Chrome Browser, Design-System Consistency, Accessibility (WCAG 2.1 A/AA),
 * RTL Typography, Interactive Study Tools & Preview Conversion-Isolation E2E Suite
 * against the isolated preview or live Cloudflare Pages Preview (`TOEFL_QA_BASE`, default `http://127.0.0.1:8788`).
 */
(async () => {
  const assert = require("node:assert/strict");
  const { chromium } = require("/tmp/toefl-accessibility/node_modules/playwright-core");
  const axe = require("/tmp/toefl-accessibility/node_modules/axe-core");

  const base = (process.env.TOEFL_QA_BASE || "http://127.0.0.1:8788").replace(/\/$/, "");
  const isCanonicalLive = /^https:\/\/toeflhouse\.com$/i.test(base);
  const browser = await chromium.launch({
    headless: true,
    executablePath: "/usr/bin/google-chrome",
    args: ["--no-sandbox", "--disable-dev-shm-usage"]
  });

  const summary = {
    base,
    isCanonicalLive,
    viewportsChecked: 0,
    pageTemplatesChecked: 0,
    axeAuditsPassed: 0,
    interactiveToolsVerified: [],
    previewConversionEventsIntercepted: 0,
    llmsManifestsVerified: false
  };

  try {
    // 1. Verify /llms.txt and /llms-full.txt + security headers + non-guarantee disclaimer + zero retired names
    for (const path of ["/llms.txt", "/llms-full.txt"]) {
      const r = await fetch(base + path, { signal: AbortSignal.timeout(15000) });
      assert.equal(r.status, 200, path + " must return HTTP 200");
      assert.match(r.headers.get("content-type") || "", /^text\/plain;\s*charset=utf-8/i);
      assert.ok(r.headers.get("strict-transport-security"), path + " missing HSTS");
      if (!isCanonicalLive) {
        assert.match(r.headers.get("x-robots-tag") || "", /noindex/i, path + " preview missing noindex");
      }
      const txt = await r.text();
      assert.match(txt, /TOEFL House/);
      assert.match(txt, /\+93 794 357 509/);
      assert.match(txt, /does not guarantee indexing, citation, or discoverability/i);
      assert.doesNotMatch(txt, /خانه موفقیت/, path + " must not contain retired name");
    }
    summary.llmsManifestsVerified = true;

    // 2. Responsive layout + single render-blocking CSS + Program Comparison Matrix + Language Switcher across EN, FA-AF, PS-AF
    for (const [root, lang, dir] of [
      ["/", "en", "ltr"],
      ["/fa/", "fa-AF", "rtl"],
      ["/ps/", "ps-AF", "rtl"]
    ]) {
      for (const width of [320, 375, 390, 768, 1024, 1280, 1440]) {
        const ctx = await browser.newContext({ viewport: { width, height: 844 }, bypassCSP: true });
        const page = await ctx.newPage();
        const pageErrors = [];
        page.on("pageerror", (e) => pageErrors.push(String(e)));
        page.on("request", (req) => {
          if (!isCanonicalLive && req.url().includes("toefl-house-conversions.alfrotan2.workers.dev")) {
            summary.previewConversionEventsIntercepted++;
          }
        });

        const res = await page.goto(base + root, { waitUntil: "networkidle", timeout: 30000 });
        assert.equal(res.status(), 200, root + " @" + width);
        assert.match(res.headers()["strict-transport-security"] || "", /max-age=31536000/);
        assert.equal(res.headers()["cross-origin-opener-policy"], "same-origin");

        const domCheck = await page.evaluate(() => ({
          lang: document.documentElement.lang,
          dir: document.documentElement.dir,
          stylesheets: document.querySelectorAll('link[rel="stylesheet"]').length,
          overflow: document.documentElement.scrollWidth > window.innerWidth + 2,
          goalFinders: document.querySelectorAll(".goal-finder").length,
          pathLinks: document.querySelectorAll(".home-paths .goal-finder-links a").length,
          teamCards: document.querySelectorAll("#teaching-team .journey-step").length,
          teamColumns: getComputedStyle(document.querySelector("#teaching-team .journey-grid")).gridTemplateColumns.split(" ").length,
          teamTargetHeight: document.querySelector("#teaching-team .text-link").getBoundingClientRect().height,
          heroPrimaryBottom: document.querySelector(".hero-actions .button-primary").getBoundingClientRect().bottom,
          heroImageTop: document.querySelector(".hero-art").getBoundingClientRect().top,
          heroSource: document.querySelector(".photo-frame > img").currentSrc,
          heroNaturalWidth: document.querySelector(".photo-frame > img").naturalWidth,
          heroBackground: getComputedStyle(document.querySelector(".hero-copy")).backgroundColor,
          hasHeader: !!document.querySelector("header.site-header"),
          hasFooter: !!document.querySelector("footer.footer"),
          langLinksCount: document.querySelectorAll(".language-links a").length,
          hasCompare: !!document.querySelector("details.program-compare-details"),
          campusShowcase: !!document.querySelector("#campus-design-title"),
          hasCfBeacon: !!document.querySelector("script[data-cf-beacon]")
        }));
        assert.equal(domCheck.lang, lang);
        assert.equal(domCheck.dir, dir);
        assert.equal(domCheck.stylesheets, 1, root + " must ship exactly 1 consolidated stylesheet");
        if (domCheck.overflow) {
          // Preserve the existing hard gate; report actual geometry to locate the offending component.
          const geometry = await page.evaluate(() => ({
            viewport: innerWidth,
            scrollWidth: document.documentElement.scrollWidth,
            offenders: [...document.querySelectorAll("body *")]
              .filter(e => !e.closest(".program-compare-wrap"))
              .map(e => {
                const r = e.getBoundingClientRect();
                const s = getComputedStyle(e);
                return { tag: e.tagName, id: e.id, cls: String(e.className).slice(0, 120),
                  parent: String(e.parentElement?.className || "").slice(0, 120),
                  left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width),
                  scrollWidth: e.scrollWidth, clientWidth: e.clientWidth, overflowX: s.overflowX };
              })
              .filter(e => e.width > 0 && (e.right > innerWidth + 2 || e.left < -2))
              .slice(0, 30)
          }));
          assert.fail(root + " horizontal overflow @" + width + " " + JSON.stringify(geometry));
        }
        assert.equal(domCheck.heroBackground,"rgba(0, 0, 0, 0)",root+" premium dark hero surface (owner-approved redesign 2026-12-29)");
        assert.ok(domCheck.heroPrimaryBottom<=844,root+" primary admission action below initial viewport @"+width+" bottom="+domCheck.heroPrimaryBottom);
        if(width>=1280)assert.ok(domCheck.heroImageTop<240,root+" campus image not prominent");
        assert.match(domCheck.heroSource,/\/assets\/aistudio\/campus-(640_c222a08a|960_85648e8f)\.webp$/);
        assert.ok(domCheck.heroNaturalWidth>0,root+" campus image failed to decode");
        assert.equal(domCheck.goalFinders,1,root+" redundant goal finder");
        assert.equal(domCheck.pathLinks,4,root+" direct academic pathways");
        assert.equal(domCheck.teamCards,2,root+" teaching model cards");
        assert.equal(domCheck.teamColumns,width<=760?1:2,root+" teaching grid @"+width);
        assert.ok(domCheck.teamTargetHeight>=44,root+" teaching CTA tap target");
        assert.equal(domCheck.hasHeader, true, root + " missing header");
        assert.equal(domCheck.hasFooter, true, root + " missing footer");
        assert.ok(domCheck.langLinksCount >= 3, root + " missing trilingual language switcher links");
        assert.equal(domCheck.hasCompare, false, root + " homepage repeats Program Comparison Matrix");
        assert.equal(domCheck.campusShowcase, true, root + " missing verified campus showcase");
        if (!isCanonicalLive) {
          assert.equal(domCheck.hasCfBeacon, false, root + " preview must omit production analytics beacon");
        }

        if(width===390||width===1440){
          const scope=width===390?".mobile-menu":".main-nav";
          if(width===390)await page.locator(".mobile-menu > summary").click();
          const catalogs=page.locator(scope+" .nav-disclosure");
          assert.equal(await catalogs.count(),2,root+" catalog count");
          for(let index=0;index<2;index++){
            const catalog=catalogs.nth(index),trigger=catalog.locator("summary");
            await trigger.click();
            assert.equal(await catalog.evaluate(el=>el.open),true,root+" catalog opens");
            assert.equal(await catalog.locator(".nav-panel a").count(),index===0?8:6);
            assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false,root+" catalog overflow");
            await trigger.press("Escape");
            assert.equal(await catalog.evaluate(el=>el.open),false,root+" Escape closes catalog");
            assert.equal(await trigger.evaluate(el=>document.activeElement===el),true,root+" restores focus");
          }
          if(width===390)await page.locator(".mobile-menu > summary").click();
        }

        // Dedicated program catalog: comparison stays fully available without homepage duplication.
        const catalogRes=await page.goto(base+root+"programs/",{waitUntil:"networkidle",timeout:30000});
        assert.equal(catalogRes.status(),200,root+" catalog");
        await page.locator("details.program-compare-details > summary").click();
        assert.equal(await page.locator("details.program-compare-details").evaluate((el) => el.open), true);
        assert.equal(
          await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2),
          false,
          root + " comparison matrix caused horizontal overflow @" + width
        );

        if (width === 390) {
          await page.addScriptTag({ content: axe.source });
          const audit = await page.evaluate(() =>
            window.axe.run(document, {
              runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
              rules: { region: { enabled: false } }
            })
          );
          const blocking = audit.violations.filter((v) => ["critical", "serious"].includes(v.impact));
          assert.deepEqual(blocking, [], root + " WCAG violations with expanded comparison matrix");
          summary.axeAuditsPassed++;
        }

        assert.deepEqual(pageErrors, [], root + " runtime JS errors");
        summary.viewportsChecked++;
        await ctx.close();
      }
    }

    // 3. Interactive 2026 TOEFL iBT 1-6 Band Target Planner across EN, FA-AF, PS-AF (including 320px narrow check)
    for (const route of [
      "/courses/toefl-preparation/",
      "/fa/courses/toefl-preparation/",
      "/ps/courses/toefl-preparation/",
      "/guides/toefl-ibt-2026/",
      "/fa/guides/toefl-ibt-2026/",
      "/ps/guides/toefl-ibt-2026/"
    ]) {
      const ctx = await browser.newContext({ viewport: { width: 320, height: 844 }, bypassCSP: true });
      const page = await ctx.newPage();
      const pageErrors = [];
      page.on("pageerror", (e) => pageErrors.push(String(e)));

      const res = await page.goto(base + route, { waitUntil: "networkidle", timeout: 30000 });
      assert.equal(res.status(), 200, route);
      assert.equal(await page.locator("#toefl-band-planner").count(), 1, route + " missing TOEFL planner");
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2),
        false,
        route + " horizontal overflow @320px"
      );

      // Click preset 5.5 and verify aria-pressed + exact ETS CEFR C1 alignment + self-study hours
      await page.locator('[data-toefl-preset="5.5"]').click();
      assert.equal(await page.locator('[data-toefl-preset="5.5"]').getAttribute("aria-pressed"), "true");
      assert.equal((await page.locator("[data-toefl-overall]").textContent()).trim(), "5.5 / 6.0");
      assert.match(await page.locator("[data-toefl-meta]").textContent(), /C1.*8–10 hrs \/ wk/);

      // Change first skill to 3.5 -> average of (3.5 + 5.5 + 5.5 + 5.5)/4 = 5.0 -> aria-pressed resets to false
      await page.locator("#toefl-band-0").selectOption("3.5");
      assert.equal(await page.locator('[data-toefl-preset="5.5"]').getAttribute("aria-pressed"), "false");
      assert.equal((await page.locator("[data-toefl-overall]").textContent()).trim(), "5.0 / 6.0");
      assert.match(await page.locator("[data-toefl-meta]").textContent(), /C1.*8–10 hrs \/ wk/);

      await page.addScriptTag({ content: axe.source });
      const audit = await page.evaluate(() =>
        window.axe.run(document, {
          runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
          rules: { region: { enabled: false } }
        })
      );
      assert.deepEqual(
        audit.violations.filter((v) => ["critical", "serious"].includes(v.impact)),
        [],
        route + " WCAG violations"
      );
      assert.deepEqual(pageErrors, [], route + " JS errors");
      summary.axeAuditsPassed++;
      summary.interactiveToolsVerified.push("planner:" + route);
      await ctx.close();
    }

    // 4. Interactive Self-Assessment Pathway Finder on /guides/ AND in-page sync + zero false conversion beacon on /admissions/
    for (const [guidesRoute, admRoute, prefix] of [
      ["/guides/", "/admissions/", "/"],
      ["/fa/guides/", "/fa/admissions/", "/fa/"],
      ["/ps/guides/", "/ps/admissions/", "/ps/"]
    ]) {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, bypassCSP: true });
      const page = await ctx.newPage();
      const pageErrors = [];
      page.on("pageerror", (e) => pageErrors.push(String(e)));
      page.on("request", (req) => {
        if (!isCanonicalLive && req.url().includes("toefl-house-conversions.alfrotan2.workers.dev")) {
          summary.previewConversionEventsIntercepted++;
        }
      });

      const gRes = await page.goto(base + guidesRoute, { waitUntil: "networkidle", timeout: 30000 });
      assert.equal(gRes.status(), 200, guidesRoute);
      // The separate live UX suite exposed a guide-index overflow; gate it before publishing.
      for(const width of [320,390]){
        await page.setViewportSize({width,height:844});
        const geometry=await page.evaluate(()=>({
          viewport:innerWidth,scrollWidth:document.documentElement.scrollWidth,
          offenders:[...document.querySelectorAll("main *")].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&(r.right>innerWidth+3||r.left< -3)}).slice(0,8).map(e=>({tag:e.tagName,id:e.id,cls:String(e.className).slice(0,100)}))
        }));
        assert.ok(geometry.scrollWidth<=width+3,guidesRoute+" overflow "+JSON.stringify(geometry));
      }

      // Verify actual library interactions, not only server markup.
      const search=page.locator("#library-query");
      await search.fill("toefl-ibt-2026");
      assert.ok(await page.locator(".growth-card:visible").count()>=1,guidesRoute+" search returned no match");
      await search.fill("zzzz-no-such-resource-12345");
      assert.equal(await page.locator(".growth-card:visible").count(),0,guidesRoute+" no-match state");
      await page.locator("[data-library-clear]").click();
      assert.equal(await page.locator(".growth-card:visible").count(),22,guidesRoute+" reset");
      await page.locator("#library-topic").selectOption("book-library-title");
      assert.equal(await page.locator(".growth-card:visible").count(),4,guidesRoute+" textbook filter");
      await page.locator("[data-library-clear]").click();

      // Beginner -> TOEFL guided to General English first
      await page.locator("[data-advisor-comfort]").selectOption("beginner");
      await page.locator("[data-advisor-goal]").selectOption("toefl-preparation");
      assert.equal(
        await page.locator("[data-advisor-apply]").getAttribute("href"),
        prefix + "admissions/?program=general-english"
      );

      // Elementary/Intermediate -> TTC guided to Academic English (EAP) bridge first
      await page.locator("[data-advisor-comfort]").selectOption("everyday");
      await page.locator("[data-advisor-goal]").selectOption("teacher-training");
      assert.equal(
        await page.locator("[data-advisor-apply]").getAttribute("href"),
        prefix + "admissions/?program=academic-english",
        "Elementary/Intermediate aiming for TTC should build EAP readiness first"
      );

      // Online format -> 1-to-1 Google Meet
      await page.locator("[data-advisor-format]").selectOption("online");
      assert.equal(
        await page.locator("[data-advisor-apply]").getAttribute("href"),
        prefix + "admissions/?program=online-individual-zoom&format=online"
      );

      await page.addScriptTag({ content: axe.source });
      const gAudit = await page.evaluate(() =>
        window.axe.run(document, {
          runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
          rules: { region: { enabled: false } }
        })
      );
      assert.deepEqual(
        gAudit.violations.filter((v) => ["critical", "serious"].includes(v.impact)),
        [],
        guidesRoute + " WCAG violations"
      );
      summary.axeAuditsPassed++;
      summary.interactiveToolsVerified.push("advisor:" + guidesRoute);

      // Check /admissions/ above-the-fold form position + in-page Pathway Advisor sync + WhatsApp click isolation
      const aRes = await page.goto(base + admRoute, { waitUntil: "networkidle", timeout: 30000 });
      assert.equal(aRes.status(), 200, admRoute);
      const formRect = await page.locator(".admissions-formbox").boundingBox();
      const selectRect = await page.locator("#v2-program").boundingBox();
      assert.ok(formRect && formRect.y < 570, admRoute + " formbox pushed too low: " + formRect?.y);
      assert.ok(selectRect && selectRect.y < 844, admRoute + " program selector below fold: " + selectRect?.y);

      await page.locator("[data-advisor-comfort]").selectOption("academic");
      await page.locator("[data-advisor-goal]").selectOption("academic-english");
      await page.locator("[data-advisor-format]").selectOption("campus");
      await page.locator("[data-advisor-apply]").click();
      assert.equal(await page.locator("#v2-program").inputValue(), "academic-english");
      assert.equal(await page.locator("#v2-program-preview").isVisible(), true);

      await page.addScriptTag({ content: axe.source });
      const aAudit = await page.evaluate(() =>
        window.axe.run(document, {
          runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
          rules: { region: { enabled: false } }
        })
      );
      assert.deepEqual(
        aAudit.violations.filter((v) => ["critical", "serious"].includes(v.impact)),
        [],
        admRoute + " WCAG violations"
      );
      assert.deepEqual(pageErrors, [], admRoute + " JS errors");
      summary.axeAuditsPassed++;
      summary.interactiveToolsVerified.push("admissions-sync:" + admRoute);
      await ctx.close();
    }

    // 5. Full Design-System Consistency & WCAG Audit across ALL Remaining Public Page Templates (EN, FA-AF, PS-AF, 404)
    for (const [pagePath, expectedStatus] of [
      ["/courses/general-english/", 200],
      ["/fa/courses/general-english/", 200],
      ["/ps/courses/general-english/", 200],
      ["/courses/academic-english/", 200],
      ["/fa/courses/academic-english/", 200],
      ["/ps/courses/academic-english/", 200],
      ["/courses/special-speaking/", 200],
      ["/fa/courses/special-speaking/", 200],
      ["/ps/courses/special-speaking/", 200],
      ["/courses/professional-writing/", 200],
      ["/fa/courses/teacher-training/", 200],
      ["/ps/courses/online-individual-zoom/", 200],
      ["/guides/english-courses-kabul/", 200],
      ["/fa/guides/got-it-series/", 200],
      ["/ps/guides/academic-reading-writing/", 200],
      ["/faculty/", 200],["/fa/faculty/", 200],["/ps/faculty/", 200],
      ["/faculty/mohammad-zia-jubran-arifi/", 200],["/fa/faculty/mohammad-zia-jubran-arifi/", 200],["/ps/faculty/mohammad-zia-jubran-arifi/", 200],
      ["/students/", 200],["/fa/students/", 200],["/ps/students/", 200],
      ["/missing-page-check-404/", 404]
    ]) {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, bypassCSP: true });
      const page = await ctx.newPage();
      const pageErrors = [];
      page.on("pageerror", (e) => pageErrors.push(String(e)));

      const res = await page.goto(base + pagePath, { waitUntil: "networkidle", timeout: 30000 });
      assert.equal(res.status(), expectedStatus, pagePath);
      const check = await page.evaluate(() => {
        const heroImg = document.querySelector(".faculty-hero .faculty-hero-photo img");
        return {
          hasHeader: !!document.querySelector("header.site-header"),
          hasFooter: !!document.querySelector("footer.footer"),
          h1Count: document.querySelectorAll("h1").length,
          overflow: document.documentElement.scrollWidth > window.innerWidth + 2,
          hasHeroImg: !!heroImg,
          heroImgLoaded: heroImg ? heroImg.complete && heroImg.naturalWidth > 0 : false
        };
      });
      assert.equal(check.hasHeader, true, pagePath + " missing header");
      assert.equal(check.hasFooter, true, pagePath + " missing footer");
      assert.equal(check.h1Count, 1, pagePath + " must have exactly 1 h1");
      assert.equal(check.overflow, false, pagePath + " overflow @390px");
      if (/\/faculty\/[^/]+\/$/.test(pagePath)) {
        assert.equal(check.hasHeroImg, true, pagePath + " missing faculty portrait <img>");
        assert.equal(check.heroImgLoaded, true, pagePath + " faculty portrait failed to decode");
      }

      await page.addScriptTag({ content: axe.source });
      const cAudit = await page.evaluate(() =>
        window.axe.run(document, {
          runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
          rules: { region: { enabled: false } }
        })
      );
      assert.deepEqual(
        cAudit.violations.filter((v) => ["critical", "serious"].includes(v.impact)),
        [],
        pagePath + " WCAG violations"
      );
      assert.deepEqual(pageErrors, [], pagePath + " JS errors");
      summary.pageTemplatesChecked++;
      summary.axeAuditsPassed++;
      await ctx.close();
    }

    if (!isCanonicalLive) {
      assert.equal(
        summary.previewConversionEventsIntercepted,
        0,
        "Preview host must emit zero live conversion events"
      );
    }

    console.log("::notice title=Browser & Accessibility QA::" + JSON.stringify(summary));
    console.log(JSON.stringify({ pass: true, ...summary }, null, 2));
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
