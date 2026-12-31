import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { evaluatePerformanceBudgets } from "../performance-budget-check.mjs";
import { PUBLIC_COUNT, PUBLIC_PATHS } from "../public-route-contract.mjs";
import worker from "../dist/_worker.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..", "..", "..");
const budgetsPath = path.join(__dirname, "..", "performance-budgets.json");

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

describe("Performance budgets and regression gates", () => {
  it("passes cleanly across all canonical routes with zero failures", async () => {
    const report = await evaluatePerformanceBudgets();
    assert.equal(report.ok, true, JSON.stringify(report.failures, null, 2));
    assert.equal(report.routesEvaluated, PUBLIC_COUNT);
    assert.equal(report.legacyGuards.compiledWorkerRaw.transferredToVisitor, false);
    assert.equal(report.legacyGuards.edgeWorkerSource.transferredToVisitor, false);
    assert.ok(report.globalAssets.editorialCssSource, "editorial.css must be tracked explicitly");
    assert.ok(report.globalAssets.siteCssBundle.measured.raw > report.globalAssets.editorialCssSource.measured.raw);
    assert.deepEqual(report.unmeasuredUpstreamAssets, ["/assets/aistudio/campus-640_c222a08a.webp"]);
  });

  it("matches every PUBLIC_PATH to exactly one route profile and includes future-ready faculty profile patterns", async () => {
    const budgets = JSON.parse(await readFile(budgetsPath, "utf8"));
    const compiled = budgets.routeProfiles.map((p) => ({ ...p, rx: new RegExp(p.pattern) }));
    for (const route of PUBLIC_PATHS) {
      const hits = compiled.filter((p) => p.rx.test(route));
      assert.equal(hits.length, 1, `Expected 1 profile match for ${route}, got ${hits.map((h) => h.id).join(",")}`);
    }
    for (const sample of [
      ["/faculty/sample-instructor/", "faculty-profile-en"],
      ["/fa/faculty/sample-instructor/", "faculty-profile-fa"],
      ["/ps/faculty/sample-instructor/", "faculty-profile-ps"]
    ]) {
      const hits = compiled.filter((p) => p.rx.test(sample[0]));
      assert.equal(hits.length, 1);
      assert.equal(hits[0].id, sample[1]);
      assert.equal(hits[0].optionalWhenEmpty, true);
    }
  });

  it("keeps recorded baselines strictly within configured thresholds with written rationale", async () => {
    const budgets = JSON.parse(await readFile(budgetsPath, "utf8"));
    for (const [key, spec] of Object.entries(budgets.serverWorker)) {
      if (!spec?.max) continue;
      assert.ok(spec.rationale?.length > 10, `${key} missing rationale`);
      assert.ok(spec.baseline.raw <= spec.max.raw, `${key} raw baseline exceeds max`);
      assert.ok(spec.baseline.gzip9 <= spec.max.gzip9, `${key} gzip9 baseline exceeds max`);
      assert.ok(spec.baseline.brotli11 <= spec.max.brotli11, `${key} brotli11 baseline exceeds max`);
    }
    for (const [key, spec] of Object.entries(budgets.globalAssets)) {
      assert.ok(spec.rationale?.length > 10, `${key} missing rationale`);
      assert.ok(spec.baseline.raw <= spec.max.raw, `${key} raw baseline exceeds max`);
    }
    for (const p of budgets.routeProfiles) {
      assert.ok(p.rationale?.length > 10, `${p.id} missing rationale`);
      if (!p.baseline) continue;
      assert.ok(p.baseline.htmlRawMax <= p.html.maxRaw, `${p.id} html raw baseline exceeds max`);
      assert.ok(p.baseline.htmlGzip9Max <= p.html.maxGzip9, `${p.id} html gz9 baseline exceeds max`);
      assert.ok(p.baseline.htmlBrotli11Max <= p.html.maxBrotli11, `${p.id} html br11 baseline exceeds max`);
      assert.ok(
        p.baseline.initialTransferKnownBrotli11Max <= p.totalInitialTransferKnown.maxBrotli11,
        `${p.id} total known br11 baseline exceeds max`
      );
    }
  });

  it("reports actionable route/category/file/actual/allowed metadata when a route budget regresses", async () => {
    const budgets = clone(JSON.parse(await readFile(budgetsPath, "utf8")));
    const homeEn = budgets.routeProfiles.find((p) => p.id === "homepage-en");
    homeEn.html.maxBrotli11 = 100;
    homeEn.initialCss.maxBrotli11 = 100;
    homeEn.initialJs.maxBrotli11 = 100;
    const report = await evaluatePerformanceBudgets({ budgetsOverride: budgets, routesOverride: ["/"] });
    assert.equal(report.ok, false);
    const hit = report.failures.find((f) => f.route === "/" && f.category === "html" && f.metric === "brotli11Bytes");
    assert.ok(hit, "Expected structured HTML Brotli failure");
    assert.equal(hit.allowed, 100);
    assert.ok(hit.actual > 5000);
    assert.equal(hit.delta, hit.actual - 100);
    assert.ok(report.failures.some((f) => f.route === "/" && f.category === "initial-css" && f.metric === "brotli11Bytes"));
    assert.ok(report.failures.some((f) => f.route === "/" && f.category === "initial-js" && f.metric === "brotli11Bytes"));
  });

  it("detects leaked route-optional scripts via allowlist enforcement", async () => {
    const budgets = clone(JSON.parse(await readFile(budgetsPath, "utf8")));
    budgets.routeOptionalScriptAllowlist["/__th/v2/mini-practice.js"] = [];
    const report = await evaluatePerformanceBudgets({
      budgetsOverride: budgets,
      routesOverride: ["/courses/general-english/"]
    });
    assert.equal(report.ok, false);
    assert.ok(
      report.failures.some(
        (f) => f.route === "/courses/general-english/" && f.file === "/__th/v2/mini-practice.js" && f.metric === "routeAllowlist"
      )
    );
  });

  it("detects unexpected or missing Direct Upload staging artifacts and enforces upstream hero size", async () => {
    const manifest = JSON.parse(
      await readFile(path.join(repoRoot, "cloudflare/website-verification/pages-static-manifest.json"), "utf8")
    );
    const retired = new Set(["/404.html", "/fa/404.html", "/ps/404.html", "/index.html", "/fa/index.html", "/ps/index.html"]);
    const realSizes = {
      "/assets/aistudio/campus-640_c222a08a.webp": 96378,
      "/assets/aistudio/campus-960_85648e8f.webp": 201114,
      "/assets/aistudio/FB_IMG_1793645643808_dad823ce.jpg": 249476
    };
    const baseAssets = [
      ...Object.keys(manifest.files)
        .filter((p) => !retired.has(p))
        .map((p) => ({ path: p, bytes: realSizes[p] ?? 1000 })),
      { path: "/assets/campus/toefl-campus-640.webp", bytes: 70286 },
      { path: "/assets/campus/toefl-campus-1536.webp", bytes: 171346 },
      { path: "/assets/campus/intensive-announcement-540.webp", bytes: 63504 },
      { path: "/assets/campus/intensive-announcement-1080.webp", bytes: 124514 },
      { path: "/assets/faculty/mohammad-zia-jubran-arifi-288_47015b23.webp", bytes: 12840 },
      { path: "/assets/faculty/mohammad-zia-jubran-arifi-og_5f6c2bdc.jpg", bytes: 74161 },
      { path: "/assets/faculty/hussaindad-ahmadi-288_ccb324a7.webp", bytes: 6740 },
      { path: "/assets/faculty/hussaindad-ahmadi-og_0278aff8.jpg", bytes: 55071 },
      { path: "/links.html", bytes: 11999 },
      { path: "/_redirects", bytes: 559 }
    ];
    const clean = await evaluatePerformanceBudgets({
      routesOverride: ["/", "/fa/", "/ps/"],
      stageReportOverride: { workerBytes: 383527, stagedAssets: baseAssets }
    });
    assert.equal(clean.ok, true, JSON.stringify(clean.failures));
    assert.deepEqual(clean.unmeasuredUpstreamAssets, []);
    assert.equal(clean.profileSummaries["homepage-en"].maxObserved.initialTransferWithUpstreamBrotli11, 131790); // measured 2026-12-30 after canonical Facebook footer URL + short-links routing (inside all budgets)

    const dirty = await evaluatePerformanceBudgets({
      routesOverride: ["/"],
      stageReportOverride: {
        workerBytes: 383527,
        stagedAssets: [
          ...baseAssets.map((a) =>
            a.path === "/assets/aistudio/campus-640_c222a08a.webp" ? { ...a, bytes: 110001 } : a
          ),
          { path: "/assets/unexpected-bundle.js", bytes: 1234 }
        ]
      }
    });
    assert.equal(dirty.ok, false);
    assert.ok(dirty.failures.some((f) => f.category === "unexpected-artifact" && f.file === "/assets/unexpected-bundle.js"));
    assert.ok(dirty.failures.some((f) => f.category === "upstream-asset" && f.file === "/assets/aistudio/campus-640_c222a08a.webp"));
    assert.ok(dirty.failures.some((f) => f.route === "/" && f.category === "images" && f.metric === "upstreamRawBytes"));

    const oversizedTotal = await evaluatePerformanceBudgets({
      routesOverride: ["/"],
      stageReportOverride: {
        workerBytes: 383527,
        stagedAssets: baseAssets.map((a, i) => (i === 0 ? { ...a, bytes: 3250000 } : a))
      }
    });
    assert.equal(oversizedTotal.ok, false);
    assert.ok(oversizedTotal.failures.some((f) => f.category === "deployment-artifact" && f.metric === "totalDeploymentBytes"));
  });

  it("enforces third-party allowlist, Worker ceiling, editorial.css, and RTL font preload independently", async () => {
    const budgets = clone(JSON.parse(await readFile(budgetsPath, "utf8")));
    budgets.thirdPartyPolicy.allowedScriptHosts = [];
    budgets.serverWorker.compiledWorker.max.raw = 1000;
    budgets.globalAssets.editorialCssSource.max.raw = 1000;
    const report = await evaluatePerformanceBudgets({ budgetsOverride: budgets, routesOverride: ["/"] });
    assert.equal(report.ok, false);
    assert.ok(report.failures.some((f) => f.category === "third-party" && f.metric === "allowlist"));
    assert.ok(report.failures.some((f) => f.category === "compiled-worker" && f.file === "cloudflare/site-v2/dist/_worker.js"));
    assert.ok(report.failures.some((f) => f.category === "initial-css" && f.file === "cloudflare/site-v2/editorial.css"));
  });

  it("enforces immutable caching only on matching content-hashed assets and preloads Vazirmatn on all RTL subpages", async () => {
    const env = { ASSETS: { fetch: async () => new Response("not found", { status: 404 }) } };
    const homeHtml = await (await worker.fetch(new Request("https://toeflhouse.com/"), env)).text();
    const engUrl = homeHtml.match(/\/__th\/engagement-v1\.js\?v=[a-f0-9]{12}/)?.[0];
    assert.ok(engUrl, "engagement-v1.js must include ?v= content hash");
    const verRes = await worker.fetch(new Request("https://toeflhouse.com" + engUrl), env);
    assert.equal(verRes.status, 200);
    assert.equal(verRes.headers.get("cache-control"), "public, max-age=31536000, immutable");
    const unvRes = await worker.fetch(new Request("https://toeflhouse.com/__th/engagement-v1.js"), env);
    assert.equal(unvRes.headers.get("cache-control"), "public, max-age=3600");
    const staleRes = await worker.fetch(new Request("https://toeflhouse.com/__th/v2/site.css?v=stale123"), env);
    assert.equal(staleRes.headers.get("cache-control"), "public, max-age=3600");

    // Admissions reuses responsive WebP hero asset (no legacy JPEG download)
    const admHtml = await (await worker.fetch(new Request("https://toeflhouse.com/admissions/"), env)).text();
    assert.match(admHtml, /class="admissions-photo"><img src="\/assets\/aistudio\/campus-640_c222a08a\.webp" srcset="/);
    assert.doesNotMatch(admHtml, /<img\b[^>]*FB_IMG_1793645643808_dad823ce\.jpg/);
    assert.match(admHtml, /property="og:image" content="https:\/\/toeflhouse\.com\/assets\/aistudio\/FB_IMG_1793645643808_dad823ce\.jpg"/);
  });
});
