/**
 * Real-Chrome Browser, Accessibility (WCAG A/AA), RTL Typography & Interactive Tools E2E Suite
 * against the isolated preview server (`TOEFL_QA_BASE`, default `http://127.0.0.1:8788`).
 */
(async () => {
  const assert = require("node:assert/strict");
  const { chromium } = require("/tmp/toefl-accessibility/node_modules/playwright-core");
  const axe = require("/tmp/toefl-accessibility/node_modules/axe-core");

  const base = (process.env.TOEFL_QA_BASE || "http://127.0.0.1:8788").replace(/\/$/, "");
  const browser = await chromium.launch({
    headless: true,
    executablePath: "/usr/bin/google-chrome",
    args: ["--no-sandbox", "--disable-dev-shm-usage"]
  });

  const summary = {
    base,
    viewportsChecked: 0,
    axeAuditsPassed: 0,
    interactiveToolsVerified: [],
    llmsManifestsVerified: false
  };

  try {
    // 1. Verify /llms.txt and /llms-full.txt + security headers
    for (const path of ["/llms.txt", "/llms-full.txt"]) {
      const r = await fetch(base + path, { signal: AbortSignal.timeout(15000) });
      assert.equal(r.status, 200, path + " must return HTTP 200");
      assert.match(r.headers.get("content-type") || "", /^text\/plain;\s*charset=utf-8/i);
      assert.ok(r.headers.get("strict-transport-security"), path + " missing HSTS");
      const txt = await r.text();
      assert.match(txt, /The TOEFL House/);
      assert.match(txt, /\+93 794 357 509/);
    }
    summary.llmsManifestsVerified = true;

    // 2. Responsive layout + single render-blocking CSS + Program Comparison Matrix across EN, FA-AF, PS-AF
    for (const [root, lang, dir] of [
      ["/", "en", "ltr"],
      ["/fa/", "fa-AF", "rtl"],
      ["/ps/", "ps-AF", "rtl"]
    ]) {
      for (const width of [320, 390, 1280]) {
        const ctx = await browser.newContext({ viewport: { width, height: 844 }, bypassCSP: true });
        const page = await ctx.newPage();
        const pageErrors = [];
        page.on("pageerror", (e) => pageErrors.push(String(e)));

        const res = await page.goto(base + root, { waitUntil: "networkidle", timeout: 30000 });
        assert.equal(res.status(), 200, root + " @" + width);
        assert.match(res.headers()["strict-transport-security"] || "", /max-age=31536000/);
        assert.equal(res.headers()["cross-origin-opener-policy"], "same-origin");
        assert.equal(res.headers()["x-frame-options"], "DENY");

        const domCheck = await page.evaluate(() => ({
          lang: document.documentElement.lang,
          dir: document.documentElement.dir,
          stylesheets: document.querySelectorAll('link[rel="stylesheet"]').length,
          overflow: document.documentElement.scrollWidth > window.innerWidth + 2,
          hasCompare: !!document.querySelector("details.program-compare-details"),
          campusShowcase: !!document.querySelector("#campus-design-title")
        }));
        assert.equal(domCheck.lang, lang);
        assert.equal(domCheck.dir, dir);
        assert.equal(domCheck.stylesheets, 1, root + " must ship exactly 1 consolidated stylesheet");
        assert.equal(domCheck.overflow, false, root + " horizontal overflow @" + width);
        assert.equal(domCheck.hasCompare, true, root + " missing Program Comparison Matrix");
        assert.equal(domCheck.campusShowcase, true, root + " missing verified campus showcase");

        // Expand Program Comparison Matrix and verify zero viewport overflow + WCAG AA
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

    // 3. Interactive 2026 TOEFL iBT 1-6 Band Target Planner across EN, FA-AF, PS-AF
    for (const route of [
      "/courses/toefl-preparation/",
      "/fa/courses/toefl-preparation/",
      "/ps/courses/toefl-preparation/",
      "/guides/toefl-ibt-2026/"
    ]) {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, bypassCSP: true });
      const page = await ctx.newPage();
      const pageErrors = [];
      page.on("pageerror", (e) => pageErrors.push(String(e)));

      const res = await page.goto(base + route, { waitUntil: "networkidle", timeout: 30000 });
      assert.equal(res.status(), 200, route);
      assert.equal(await page.locator("#toefl-band-planner").count(), 1, route + " missing TOEFL planner");

      // Click preset 5.5 and verify live client-side recalculation
      await page.locator('[data-toefl-preset="5.5"]').click();
      assert.equal((await page.locator("[data-toefl-overall]").textContent()).trim(), "5.5 / 6.0");
      assert.match(await page.locator("[data-toefl-meta]").textContent(), /C1\+.*107–113/);

      // Change first skill to 3.5 -> average of (3.5 + 5.5 + 5.5 + 5.5)/4 = 5.0
      await page.locator("#toefl-band-0").selectOption("3.5");
      assert.equal((await page.locator("[data-toefl-overall]").textContent()).trim(), "5.0 / 6.0");
      assert.match(await page.locator("[data-toefl-meta]").textContent(), /C1.*95–106/);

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

    // 4. Interactive Self-Assessment Pathway Finder on /guides/ AND in-page sync on /admissions/
    for (const [guidesRoute, admRoute, prefix] of [
      ["/guides/", "/admissions/", "/"],
      ["/fa/guides/", "/fa/admissions/", "/fa/"],
      ["/ps/guides/", "/ps/admissions/", "/ps/"]
    ]) {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, bypassCSP: true });
      const page = await ctx.newPage();
      const pageErrors = [];
      page.on("pageerror", (e) => pageErrors.push(String(e)));

      // Check /guides/ Pathway Advisor
      const gRes = await page.goto(base + guidesRoute, { waitUntil: "networkidle", timeout: 30000 });
      assert.equal(gRes.status(), 200, guidesRoute);
      await page.locator("[data-advisor-comfort]").selectOption("beginner");
      await page.locator("[data-advisor-goal]").selectOption("toefl-preparation");
      assert.equal(
        await page.locator("[data-advisor-apply]").getAttribute("href"),
        prefix + "admissions/?program=general-english",
        "Beginner aiming for TOEFL should be guided to General English foundation first"
      );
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

      // Check /admissions/ above-the-fold form position + in-page Pathway Advisor sync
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

    // 5. Academic supplements on remaining courses (EN, FA-AF, PS-AF)
    for (const coursePath of [
      "/courses/professional-writing/",
      "/fa/courses/teacher-training/",
      "/ps/courses/online-individual-zoom/"
    ]) {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, bypassCSP: true });
      const page = await ctx.newPage();
      const res = await page.goto(base + coursePath, { waitUntil: "networkidle", timeout: 30000 });
      assert.equal(res.status(), 200, coursePath);
      assert.equal(await page.locator("#course-academic-supplement").count(), 1, coursePath);
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2),
        false,
        coursePath + " overflow"
      );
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
        coursePath + " WCAG violations"
      );
      summary.axeAuditsPassed++;
      await ctx.close();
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
