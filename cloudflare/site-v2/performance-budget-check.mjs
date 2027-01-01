#!/usr/bin/env node
/**
 * Deterministic Route-Aware Performance Budget & Artifact Integrity Gate.
 *
 * Reads `cloudflare/site-v2/performance-budgets.json` and evaluates:
 *   1. Legacy hard raw-byte CI guards (preserved, never relaxed).
 *   2. Server-side compiled Worker and edge source budgets (raw, gzip-9, Brotli-11).
 *   3. Global Worker-served and vendored assets (raw, gzip-9, Brotli-11, Cache-Control).
 *   4. Every canonical route in `PUBLIC_PATHS` (evaluated in-process via
 *      `worker.fetch()` against the local compiled `dist/_worker.js` using
 *      synthetic production/preview `Request` origins — does NOT make live
 *      network requests to production; matched to exactly one route profile):
 *      HTML, initial CSS, initial first-party JS, fonts, Worker-owned eager images,
 *      third-party policy (production vs preview isolation), deferred resources,
 *      render-blocking counts, inline executable JS, preload directives, image dims,
 *      route-optional script allowlists, and broken internal asset references.
 *   5. Optional Cloudflare Pages Direct Upload staging report (`--stage-report`),
 *      verifying exact manifest membership (detecting unexpected deployment files),
 *      total uncompressed deployment output, and real upstream image budgets.
 *
 * Usage:
 *   node cloudflare/site-v2/performance-budget-check.mjs [--summary] [--json]
 *     [--out path/to/report.json]
 *     [--stage-report cloudflare/site-v2/dist/pages-direct-upload-report.json]
 */
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { brotliCompressSync, constants as zlibConstants, gzipSync } from "node:zlib";
import { PUBLIC_COUNT, PUBLIC_PATHS } from "./public-route-contract.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..", "..");
const PROD_ORIGIN = "https://toeflhouse.com";
const PREVIEW_ORIGIN = "https://preview.toeflhouse.pages.dev";
const RETIRED_LEGACY_HTML = new Set([
  "/404.html",
  "/fa/404.html",
  "/ps/404.html",
  "/index.html",
  "/fa/index.html",
  "/ps/index.html"
]);
const FONT_PATH = "/__th/v2/font/vazirmatn-33.003.woff2";
const FONT_PRELOAD_MARKER = `<link rel="preload" href="${FONT_PATH}" as="font" type="font/woff2" crossorigin>`;

export function measureBytes(input, binary = false) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input);
  if (binary) {
    return { raw: buf.byteLength, gzip9: buf.byteLength, brotli11: buf.byteLength };
  }
  return {
    raw: buf.byteLength,
    gzip9: gzipSync(buf, { level: 9 }).byteLength,
    brotli11: brotliCompressSync(buf, {
      params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 11 }
    }).byteLength
  };
}

function sha256(buf) {
  return createHash("sha256").update(buf).digest("hex");
}

function parseAttr(tag, name) {
  const m = tag.match(new RegExp(`\\b${name}="([^"]*)"`, "i"));
  return m ? m[1] : null;
}

function parseHtmlResources(html) {
  const stylesheets = [...html.matchAll(/<link\b[^>]*>/gi)]
    .map((m) => m[0])
    .filter((t) => (parseAttr(t, "rel") || "").toLowerCase().split(/\s+/).includes("stylesheet"))
    .map((t) => ({ href: parseAttr(t, "href") || "", media: parseAttr(t, "media") || "" }));

  const preloads = [...html.matchAll(/<link\b[^>]*>/gi)]
    .map((m) => m[0])
    .filter((t) => (parseAttr(t, "rel") || "").toLowerCase().split(/\s+/).includes("preload"))
    .map((t) => ({
      href: parseAttr(t, "href") || "",
      as: (parseAttr(t, "as") || "").toLowerCase(),
      fetchpriority: (parseAttr(t, "fetchpriority") || "").toLowerCase(),
      crossorigin: /\bcrossorigin\b/i.test(t)
    }));

  const scriptTags = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].map((m) => {
    const attrs = m[1];
    const src = parseAttr(`<script ${attrs}>`, "src");
    const type = (parseAttr(`<script ${attrs}>`, "type") || "").toLowerCase();
    return {
      src,
      type,
      defer: /\bdefer\b/i.test(attrs),
      async: /\basync\b/i.test(attrs),
      body: m[2]
    };
  });

  const externalScripts = scriptTags.filter((s) => Boolean(s.src));
  const inlineExecutableScripts = scriptTags.filter(
    (s) => !s.src && s.type !== "application/ld+json" && s.type !== "application/json"
  );

  const images = [...html.matchAll(/<img\b[^>]*>/gi)].map((m) => {
    const tag = m[0];
    return {
      src: parseAttr(tag, "src") || "",
      loading: (parseAttr(tag, "loading") || "eager").toLowerCase(),
      fetchpriority: (parseAttr(tag, "fetchpriority") || "").toLowerCase(),
      hasWidth: /\bwidth="\d+"/i.test(tag),
      hasHeight: /\bheight="\d+"/i.test(tag)
    };
  });

  const videos = [...html.matchAll(/<video\b([^>]*)>([\s\S]*?)<\/video>/gi)].map((m) => {
    const open = `<video ${m[1]}>`;
    const sources = [...m[2].matchAll(/<source\b[^>]*\bsrc="([^"]+)"/gi)].map((s) => s[1]);
    return {
      preload: (parseAttr(open, "preload") || "").toLowerCase(),
      poster: parseAttr(open, "poster") || "",
      sources
    };
  });

  return { stylesheets, preloads, externalScripts, inlineExecutableScripts, images, videos };
}

function addFailure(failures, { route, category, file, metric, actual, allowed, message }) {
  const delta =
    typeof actual === "number" && typeof allowed === "number" ? actual - allowed : null;
  failures.push({ route, category, file, metric, actual, allowed, delta, message });
}

function checkTriple(failures, ctx, measured, max) {
  for (const [key, alt] of [
    ["raw", "maxRaw"],
    ["gzip9", "maxGzip9"],
    ["brotli11", "maxBrotli11"]
  ]) {
    const limit = typeof max?.[key] === "number" ? max[key] : typeof max?.[alt] === "number" ? max[alt] : null;
    if (limit !== null && measured[key] > limit) {
      addFailure(failures, {
        ...ctx,
        metric: `${key}Bytes`,
        actual: measured[key],
        allowed: limit,
        message: `${ctx.category} ${ctx.file} (${key}) is ${measured[key]} B, exceeding ${limit} B by +${measured[key] - limit} B`
      });
    }
  }
}

export async function evaluatePerformanceBudgets({
  budgetsPath = path.join(__dirname, "performance-budgets.json"),
  workerModulePath = path.join(__dirname, "dist", "_worker.js"),
  manifestPath = path.join(repoRoot, "cloudflare", "website-verification", "pages-static-manifest.json"),
  stageReportPath = null,
  budgetsOverride = null,
  stageReportOverride = null,
  routesOverride = null
} = {}) {
  const budgets = budgetsOverride || JSON.parse(await readFile(budgetsPath, "utf8"));
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  const manifestPaths = new Set(Object.keys(manifest.files || {}));
  const stageReport = stageReportOverride
    ? stageReportOverride
    : stageReportPath
      ? JSON.parse(await readFile(stageReportPath, "utf8"))
      : null;

  const workerUrl = pathToFileURL(workerModulePath);
  const { default: worker } = await import(workerUrl.href);

  const [campus640, campus1536, fontB64] = await Promise.all([
    readFile(path.join(__dirname, "campus-assets", "toefl-campus-640.webp")),
    readFile(path.join(__dirname, "campus-assets", "toefl-campus-1536.webp")),
    readFile(path.join(repoRoot, budgets.globalAssets.dariFont.vendoredBase64), "utf8")
  ]);
  const fontBytes = Buffer.from(fontB64.trim(), "base64");
  const facultyDir = path.join(__dirname, "faculty-assets");
  const facultyFileNames = (await readdir(facultyDir, { withFileTypes: true }).catch(() => []))
    .filter((d) => d.isFile() && /\.(?:webp|jpe?g|png)(?:\.b64)?$/i.test(d.name))
    .map((d) => d.name)
    .sort();
  const facultyMap = Object.fromEntries(
    await Promise.all(
      facultyFileNames.map(async (name) => [
        `/assets/faculty/${name.replace(/\.b64$/, "")}`,
        {
          bytes: name.endsWith(".b64") ? Buffer.from((await readFile(path.join(facultyDir, name), "utf8")).trim(), "base64") : await readFile(path.join(facultyDir, name)),
          type: /\.webp$/i.test(name) ? "image/webp" : /\.png$/i.test(name) ? "image/png" : "image/jpeg"
        }
      ])
    )
  );
  const localFacultySizes = new Map(Object.entries(facultyMap).map(([p, v]) => [p, v.bytes.byteLength]));
  const campusMap = {
    "/assets/campus/toefl-campus-640.webp": campus640,
    "/assets/campus/toefl-campus-1536.webp": campus1536,
    "/assets/campus/intensive-announcement-540.webp": Buffer.from((await readFile(path.join(__dirname, "campus-assets", "intensive-announcement-540.webp.b64"), "utf8")).trim(), "base64"),
    "/assets/campus/intensive-announcement-1080.webp": Buffer.from((await readFile(path.join(__dirname, "campus-assets", "intensive-announcement-1080.webp.b64"), "utf8")).trim(), "base64")
  };

  const env = {
    CAMPUS_ASSETS: {
      async fetch(req) {
        const p = new URL(req.url).pathname;
        if (campusMap[p]) {
          return new Response(req.method === "HEAD" ? null : campusMap[p], {
            status: 200,
            headers: { "Content-Type": "image/webp" }
          });
        }
        return new Response("Not found", { status: 404 });
      }
    },
    ASSETS: {
      async fetch(req) {
        const p = new URL(req.url).pathname;
        if (campusMap[p]) {
          return new Response(req.method === "HEAD" ? null : campusMap[p], {
            status: 200,
            headers: { "Content-Type": "image/webp" }
          });
        }
        if (Object.hasOwn(facultyMap, p)) {
          return new Response(req.method === "HEAD" ? null : facultyMap[p].bytes, {
            status: 200,
            headers: { "Content-Type": facultyMap[p].type }
          });
        }
        return new Response("Not found", { status: 404 });
      }
    }
  };

  const failures = [];
  const report = {
    schemaVersion: 1,
    measuredAt: new Date().toISOString(),
    budgetFile: path.relative(repoRoot, budgetsPath),
    productionOrigin: PROD_ORIGIN,
    routeContractCount: PUBLIC_COUNT,
    stageReportUsed: Boolean(stageReport),
    legacyGuards: {},
    serverWorker: {},
    globalAssets: {},
    deploymentArtifact: null,
    profileSummaries: {},
    routesEvaluated: 0,
    unmeasuredUpstreamAssets: [],
    failures: []
  };

  // 1. Legacy hard raw-byte guards (strict `<`)
  for (const [key, guard] of Object.entries(budgets.legacyGuards)) {
    if (!guard || typeof guard !== "object" || !guard.file) continue;
    const abs = path.join(repoRoot, guard.file);
    const bytes = (await stat(abs)).size;
    report.legacyGuards[key] = {
      file: guard.file,
      actualBytes: bytes,
      maxBytesExclusive: guard.maxBytesExclusive,
      headroomBytes: guard.maxBytesExclusive - 1 - bytes,
      pass: bytes < guard.maxBytesExclusive,
      transferredToVisitor: guard.transferredToVisitor
    };
    if (!(bytes < guard.maxBytesExclusive)) {
      addFailure(failures, {
        route: "(build)",
        category: "legacy-guard",
        file: guard.file,
        metric: "rawBytes",
        actual: bytes,
        allowed: guard.maxBytesExclusive - 1,
        message: `Legacy guard ${key} failed: ${guard.file} is ${bytes} B (must be < ${guard.maxBytesExclusive} B)`
      });
    }
  }

  // 2. Server-side compiled Worker & edge source (raw, gzip-9, Brotli-11)
  for (const key of ["compiledWorker", "edgeWorkerSource"]) {
    const spec = budgets.serverWorker[key];
    const buf = await readFile(path.join(repoRoot, spec.file));
    const measured = measureBytes(buf);
    report.serverWorker[key] = { file: spec.file, measured, max: spec.max, transferredToVisitor: false };
    checkTriple(
      failures,
      { route: "(server-worker)", category: "compiled-worker", file: spec.file },
      measured,
      spec.max
    );
  }

  // 3. Global assets (disk + Worker-served endpoints + Cache-Control checks)
  const assetCache = new Map();
  async function fetchWorkerAsset(urlPathWithQuery, binary = false) {
    if (assetCache.has(urlPathWithQuery)) return assetCache.get(urlPathWithQuery);
    const res = await worker.fetch(new Request(PROD_ORIGIN + urlPathWithQuery), env);
    const buf = Buffer.from(await res.arrayBuffer());
    const entry = {
      status: res.status,
      cacheControl: res.headers.get("cache-control") || "",
      contentType: res.headers.get("content-type") || "",
      measured: measureBytes(buf, binary)
    };
    assetCache.set(urlPathWithQuery, entry);
    return entry;
  }

  // Discover active versioned URLs directly from rendered HTML
  const homeRes = await worker.fetch(new Request(PROD_ORIGIN + "/"), env);
  const homeHtml = await homeRes.text();
  const admHtml = await (await worker.fetch(new Request(PROD_ORIGIN + "/admissions/"), env)).text();
  const geHtml = await (await worker.fetch(new Request(PROD_ORIGIN + "/courses/general-english/"), env)).text();
  const discovered = {
    siteCssBundle: homeHtml.match(/\/__th\/v2\/site\.css\?v=[a-f0-9]+/)?.[0] || "/__th/v2/site.css",
    siteJs: homeHtml.match(/\/__th\/v2\/site\.js\?v=[a-f0-9]+/)?.[0] || "/__th/v2/site.js",
    engagementJs: homeHtml.match(/\/__th\/engagement-v1\.js(?:\?v=[a-f0-9]+)?/)?.[0] || "/__th/engagement-v1.js",
    studyToolsJs: admHtml.match(/\/__th\/v2\/study-tools\.js\?v=[a-f0-9]+/)?.[0] || "/__th/v2/study-tools.js",
    miniPracticeJs: geHtml.match(/\/__th\/v2\/mini-practice\.js\?v=[a-f0-9]+/)?.[0] || "/__th/v2/mini-practice.js",
    brandLogo: homeHtml.match(/\/__th\/v2\/brand\.webp\?v=[a-f0-9]+/)?.[0] || "/__th/v2/brand.webp"
  };

  for (const [key, spec] of Object.entries(budgets.globalAssets)) {
    if (spec.file) {
      const buf = await readFile(path.join(repoRoot, spec.file));
      const measured = measureBytes(buf, Boolean(spec.binary));
      report.globalAssets[key] = { file: spec.file, scope: spec.scope, measured, max: spec.max };
      checkTriple(
        failures,
        { route: "(global-asset)", category: spec.category, file: spec.file },
        measured,
        spec.max
      );
      continue;
    }
    if (spec.vendoredBase64) {
      const digest = sha256(fontBytes);
      const measured = measureBytes(fontBytes, true);
      report.globalAssets[key] = {
        file: spec.endpoint,
        scope: spec.scope,
        measured,
        sha256: digest,
        max: spec.max
      };
      if (spec.expectedSha256 && digest !== spec.expectedSha256) {
        addFailure(failures, {
          route: "(global-asset)",
          category: "fonts",
          file: spec.vendoredBase64,
          metric: "sha256",
          actual: digest,
          allowed: spec.expectedSha256,
          message: `Vendored font SHA-256 mismatch: got ${digest}, expected ${spec.expectedSha256}`
        });
      }
      checkTriple(
        failures,
        { route: "(global-asset)", category: spec.category, file: spec.endpoint },
        measured,
        spec.max
      );
      continue;
    }
    if (spec.endpoint) {
      const targetUrl = discovered[key] || spec.endpoint;
      const fetched = await fetchWorkerAsset(targetUrl, Boolean(spec.binary));
      report.globalAssets[key] = {
        file: targetUrl,
        scope: spec.scope,
        status: fetched.status,
        cacheControl: fetched.cacheControl,
        measured: fetched.measured,
        max: spec.max
      };
      if (fetched.status !== 200) {
        addFailure(failures, {
          route: "(global-asset)",
          category: spec.category,
          file: targetUrl,
          metric: "httpStatus",
          actual: fetched.status,
          allowed: 200,
          message: `Asset ${targetUrl} returned HTTP ${fetched.status}`
        });
        continue;
      }
      if (spec.versioned) {
        if (!/\?v=[a-f0-9]{12}$/.test(targetUrl)) {
          addFailure(failures, {
            route: "(global-asset)",
            category: "cache-policy",
            file: targetUrl,
            metric: "versionQuery",
            actual: targetUrl,
            allowed: `${spec.endpoint}?v=<12-hex>`,
            message: `Expected content-hashed ?v= query on ${spec.endpoint}`
          });
        } else if (!/max-age=31536000/i.test(fetched.cacheControl) || !/\bimmutable\b/i.test(fetched.cacheControl)) {
          addFailure(failures, {
            route: "(global-asset)",
            category: "cache-policy",
            file: targetUrl,
            metric: "cacheControl",
            actual: fetched.cacheControl,
            allowed: "public, max-age=31536000, immutable",
            message: `Fingerprinted asset ${targetUrl} missing 1-year immutable Cache-Control (got "${fetched.cacheControl}")`
          });
        }
        const unversioned = await fetchWorkerAsset(spec.endpoint, Boolean(spec.binary));
        if (/\bimmutable\b/i.test(unversioned.cacheControl)) {
          addFailure(failures, {
            route: "(global-asset)",
            category: "cache-policy",
            file: spec.endpoint,
            metric: "cacheControl",
            actual: unversioned.cacheControl,
            allowed: "public, max-age=3600 (without immutable)",
            message: `Unversioned asset ${spec.endpoint} must not send immutable (got "${unversioned.cacheControl}")`
          });
        }
      }
      checkTriple(
        failures,
        { route: "(global-asset)", category: spec.category, file: targetUrl },
        fetched.measured,
        spec.max
      );
    }
  }

  // 4. Optional Direct Upload deployment artifact verification
  const stagedAssetSizes = new Map();
  if (stageReport) {
    const dep = budgets.deploymentArtifact;
    const stagedAssets = Array.isArray(stageReport.stagedAssets) ? stageReport.stagedAssets : [];
    const expectedStatic = new Set([
      ...[...manifestPaths].filter((p) => !RETIRED_LEGACY_HTML.has(p)),
      "/assets/campus/toefl-campus-640.webp",
      "/assets/campus/toefl-campus-1536.webp",
      "/assets/campus/intensive-announcement-540.webp",
      "/assets/campus/intensive-announcement-1080.webp",
      ...Object.keys(facultyMap),
      "/links.html",
      "/_redirects"
    ]);
    let staticTotal = 0;
    const seen = new Set();
    for (const asset of stagedAssets) {
      seen.add(asset.path);
      stagedAssetSizes.set(asset.path, asset.bytes);
      staticTotal += Number(asset.bytes || 0);
      if (!expectedStatic.has(asset.path)) {
        addFailure(failures, {
          route: "(deployment-artifact)",
          category: "unexpected-artifact",
          file: asset.path,
          metric: "manifestMembership",
          actual: "present",
          allowed: "not in allowlist",
          message: `Unexpected staged deployment asset: ${asset.path}`
        });
      }
      const cap = dep.maxUpstreamAssetBytes?.[asset.path];
      if (typeof cap === "number" && asset.bytes > cap) {
        addFailure(failures, {
          route: "(deployment-artifact)",
          category: "upstream-asset",
          file: asset.path,
          metric: "rawBytes",
          actual: asset.bytes,
          allowed: cap,
          message: `Staged asset ${asset.path} is ${asset.bytes} B, exceeding ${cap} B`
        });
      }
    }
    for (const reqPath of expectedStatic) {
      if (!seen.has(reqPath)) {
        addFailure(failures, {
          route: "(deployment-artifact)",
          category: "missing-artifact",
          file: reqPath,
          metric: "manifestMembership",
          actual: "missing",
          allowed: "present",
          message: `Missing required staged deployment asset: ${reqPath}`
        });
      }
    }
    const workerRaw = Number(stageReport.workerBytes || 0);
    const totalDeploymentBytes = workerRaw + staticTotal;
    report.deploymentArtifact = {
      workerBytes: workerRaw,
      staticAssetCount: stagedAssets.length,
      staticAssetsBytes: staticTotal,
      totalDeploymentBytes,
      maxTotalDeploymentBytes: dep.maxTotalDeploymentBytes,
      upstreamMeasured: Object.fromEntries(
        Object.keys(dep.maxUpstreamAssetBytes || {}).map((k) => [k, stagedAssetSizes.get(k) ?? null])
      )
    };
    if (stagedAssets.length !== dep.expectedTotalStaticAssets) {
      addFailure(failures, {
        route: "(deployment-artifact)",
        category: "deployment-artifact",
        file: "pages-direct-upload-report.json",
        metric: "staticAssetCount",
        actual: stagedAssets.length,
        allowed: dep.expectedTotalStaticAssets,
        message: `Expected ${dep.expectedTotalStaticAssets} staged static assets, found ${stagedAssets.length}`
      });
    }
    if (totalDeploymentBytes > dep.maxTotalDeploymentBytes) {
      addFailure(failures, {
        route: "(deployment-artifact)",
        category: "deployment-artifact",
        file: "dist/pages-direct-upload/",
        metric: "totalDeploymentBytes",
        actual: totalDeploymentBytes,
        allowed: dep.maxTotalDeploymentBytes,
        message: `Total Direct Upload bundle is ${totalDeploymentBytes} B, exceeding ${dep.maxTotalDeploymentBytes} B`
      });
    }
  }

  // 5. Route-aware sweep across all canonical routes
  const compiledProfiles = budgets.routeProfiles.map((p) => ({
    ...p,
    regex: new RegExp(p.pattern),
    matched: [],
    maxObserved: {
      htmlRaw: 0,
      htmlGzip9: 0,
      htmlBrotli11: 0,
      cssBrotli11: 0,
      jsBrotli11: 0,
      jsRequests: 0,
      fontsBytes: 0,
      initialTransferKnownGzip9: 0,
      initialTransferKnownBrotli11: 0,
      initialTransferWithUpstreamBrotli11: null,
      worstRoute: null
    }
  }));
  const scriptAllowlist = Object.fromEntries(
    Object.entries(budgets.routeOptionalScriptAllowlist || {}).map(([src, patterns]) => [
      src,
      patterns.map((pat) => new RegExp(pat))
    ])
  );
  const allowedTpHosts = new Set(budgets.thirdPartyPolicy.allowedScriptHosts || []);
  const allowedTpScripts = new Set(budgets.thirdPartyPolicy.allowedScripts || []);
  const allowedVideoHosts = new Set(budgets.deferredMediaPolicy.allowedVideoHosts || []);
  const unmeasuredUpstream = new Set();

  const routes = routesOverride || PUBLIC_PATHS;
  for (const route of routes) {
    const matches = compiledProfiles.filter((p) => p.regex.test(route));
    if (matches.length !== 1) {
      addFailure(failures, {
        route,
        category: "route-profile",
        file: "performance-budgets.json",
        metric: "profileMatches",
        actual: matches.length,
        allowed: 1,
        message: `Route ${route} matched ${matches.length} profiles (${matches.map((m) => m.id).join(", ") || "none"})`
      });
      continue;
    }
    const profile = matches[0];
    profile.matched.push(route);

    const prodRes = await worker.fetch(new Request(PROD_ORIGIN + route), env);
    if (prodRes.status !== 200) {
      addFailure(failures, {
        route,
        category: "html",
        file: route,
        metric: "httpStatus",
        actual: prodRes.status,
        allowed: 200,
        message: `Canonical route ${route} returned HTTP ${prodRes.status}`
      });
      continue;
    }
    const html = await prodRes.text();
    const htmlBytes = measureBytes(html);
    const parsed = parseHtmlResources(html);

    checkTriple(failures, { route, category: "html", file: route }, htmlBytes, profile.html);

    // Render-blocking stylesheets & CSS sum
    const blockingStyles = parsed.stylesheets.filter((s) => !s.media || s.media === "all" || s.media === "screen");
    if (blockingStyles.length > budgets.thirdPartyPolicy.maxRenderBlockingStylesheets) {
      addFailure(failures, {
        route,
        category: "initial-css",
        file: blockingStyles.map((s) => s.href).join(", "),
        metric: "renderBlockingStylesheets",
        actual: blockingStyles.length,
        allowed: budgets.thirdPartyPolicy.maxRenderBlockingStylesheets,
        message: `${route} has ${blockingStyles.length} render-blocking stylesheets`
      });
    }
    if (parsed.stylesheets.length > profile.initialCss.maxRequests) {
      addFailure(failures, {
        route,
        category: "initial-css",
        file: route,
        metric: "requests",
        actual: parsed.stylesheets.length,
        allowed: profile.initialCss.maxRequests,
        message: `${route} loads ${parsed.stylesheets.length} stylesheets (allowed ${profile.initialCss.maxRequests})`
      });
    }
    const cssSum = { raw: 0, gzip9: 0, brotli11: 0 };
    for (const st of parsed.stylesheets) {
      if (st.href.startsWith("/")) {
        const a = await fetchWorkerAsset(st.href);
        if (a.status !== 200) {
          addFailure(failures, {
            route,
            category: "missing-asset",
            file: st.href,
            metric: "httpStatus",
            actual: a.status,
            allowed: 200,
            message: `${route} references missing stylesheet ${st.href}`
          });
        } else {
          cssSum.raw += a.measured.raw;
          cssSum.gzip9 += a.measured.gzip9;
          cssSum.brotli11 += a.measured.brotli11;
        }
      }
    }
    checkTriple(failures, { route, category: "initial-css", file: parsed.stylesheets.map((s) => s.href).join(",") }, cssSum, profile.initialCss);

    // Inline executable JS & render-blocking scripts
    if (parsed.inlineExecutableScripts.length > budgets.thirdPartyPolicy.maxInlineExecutableScripts) {
      addFailure(failures, {
        route,
        category: "initial-js",
        file: route,
        metric: "inlineExecutableScripts",
        actual: parsed.inlineExecutableScripts.length,
        allowed: budgets.thirdPartyPolicy.maxInlineExecutableScripts,
        message: `${route} contains ${parsed.inlineExecutableScripts.length} inline executable <script> tags`
      });
    }
    const blockingScripts = parsed.externalScripts.filter((s) => !s.defer && !s.async && s.type !== "module");
    if (blockingScripts.length > budgets.thirdPartyPolicy.maxRenderBlockingScripts) {
      addFailure(failures, {
        route,
        category: "initial-js",
        file: blockingScripts.map((s) => s.src).join(", "),
        metric: "renderBlockingScripts",
        actual: blockingScripts.length,
        allowed: budgets.thirdPartyPolicy.maxRenderBlockingScripts,
        message: `${route} contains parser-blocking script(s): ${blockingScripts.map((s) => s.src).join(", ")}`
      });
    }

    // Separate first-party vs third-party external scripts
    const firstPartyScripts = [];
    const thirdPartyScripts = [];
    for (const s of parsed.externalScripts) {
      if (/^https?:\/\//i.test(s.src)) {
        const u = new URL(s.src);
        if (u.origin === PROD_ORIGIN) firstPartyScripts.push(u.pathname + u.search);
        else thirdPartyScripts.push(s.src);
      } else {
        firstPartyScripts.push(s.src);
      }
    }

    // Route-optional script allowlist & 1P JS sum
    const jsSum = { raw: 0, gzip9: 0, brotli11: 0 };
    const seen1p = new Set();
    for (const src of firstPartyScripts) {
      const bare = src.split("?")[0];
      if (scriptAllowlist[bare] && !scriptAllowlist[bare].some((rx) => rx.test(route))) {
        addFailure(failures, {
          route,
          category: "initial-js",
          file: bare,
          metric: "routeAllowlist",
          actual: "loaded",
          allowed: "not allowed on this route",
          message: `Route-optional script ${bare} leaked onto ${route}`
        });
      }
      if (!seen1p.has(src)) {
        seen1p.add(src);
        const a = await fetchWorkerAsset(src);
        if (a.status !== 200) {
          addFailure(failures, {
            route,
            category: "missing-asset",
            file: src,
            metric: "httpStatus",
            actual: a.status,
            allowed: 200,
            message: `${route} references missing script ${src}`
          });
        } else {
          jsSum.raw += a.measured.raw;
          jsSum.gzip9 += a.measured.gzip9;
          jsSum.brotli11 += a.measured.brotli11;
        }
      }
    }
    if (seen1p.size > profile.initialJs.maxRequests) {
      addFailure(failures, {
        route,
        category: "initial-js",
        file: [...seen1p].join(", "),
        metric: "requests",
        actual: seen1p.size,
        allowed: profile.initialJs.maxRequests,
        message: `${route} loads ${seen1p.size} first-party scripts (allowed ${profile.initialJs.maxRequests})`
      });
    }
    checkTriple(failures, { route, category: "initial-js", file: [...seen1p].join(",") }, jsSum, profile.initialJs);

    // Third-party script allowlist (production)
    for (const tp of thirdPartyScripts) {
      const u = new URL(tp);
      if (!allowedTpHosts.has(u.hostname) || !allowedTpScripts.has(u.origin + u.pathname)) {
        addFailure(failures, {
          route,
          category: "third-party",
          file: tp,
          metric: "allowlist",
          actual: tp,
          allowed: [...allowedTpScripts].join(", "),
          message: `Unapproved third-party script on ${route}: ${tp}`
        });
      }
    }
    if (thirdPartyScripts.length > budgets.thirdPartyPolicy.maxInitialThirdPartyScriptsProduction) {
      addFailure(failures, {
        route,
        category: "third-party",
        file: thirdPartyScripts.join(", "),
        metric: "requests",
        actual: thirdPartyScripts.length,
        allowed: budgets.thirdPartyPolicy.maxInitialThirdPartyScriptsProduction,
        message: `${route} loads ${thirdPartyScripts.length} third-party scripts (allowed ${budgets.thirdPartyPolicy.maxInitialThirdPartyScriptsProduction})`
      });
    }

    // Preview isolation check (0 third-party scripts, X-Robots-Tag noindex)
    const prevRes = await worker.fetch(new Request(PREVIEW_ORIGIN + route), env);
    if (!/noindex/i.test(prevRes.headers.get("x-robots-tag") || "")) {
      addFailure(failures, {
        route,
        category: "preview-isolation",
        file: route,
        metric: "xRobotsTag",
        actual: prevRes.headers.get("x-robots-tag") || "(none)",
        allowed: "noindex",
        message: `Preview response for ${route} missing X-Robots-Tag: noindex`
      });
    }
    const prevHtml = await prevRes.text();
    const prevTp = parseHtmlResources(prevHtml).externalScripts.filter(
      (s) => /^https?:\/\//i.test(s.src) && new URL(s.src).origin !== PREVIEW_ORIGIN
    );
    if (prevTp.length > budgets.thirdPartyPolicy.maxInitialThirdPartyScriptsPreview) {
      addFailure(failures, {
        route,
        category: "third-party",
        file: prevTp.map((s) => s.src).join(", "),
        metric: "previewRequests",
        actual: prevTp.length,
        allowed: budgets.thirdPartyPolicy.maxInitialThirdPartyScriptsPreview,
        message: `Preview ${route} leaked ${prevTp.length} third-party script(s)`
      });
    }

    // Fonts & preload discipline
    const hasFontPreload = html.includes(FONT_PRELOAD_MARKER);
    if (profile.requireFontPreload && !hasFontPreload) {
      addFailure(failures, {
        route,
        category: "fonts",
        file: FONT_PATH,
        metric: "preload",
        actual: false,
        allowed: true,
        message: `RTL route ${route} missing Vazirmatn font preload (causes FCP/LCP delay and CLS)`
      });
    }
    if (!profile.requireFontPreload && hasFontPreload) {
      addFailure(failures, {
        route,
        category: "fonts",
        file: FONT_PATH,
        metric: "preload",
        actual: true,
        allowed: false,
        message: `English route ${route} must not preload RTL Vazirmatn font`
      });
    }
    const fontLoadedBytes = profile.locale === "en" ? 0 : fontBytes.byteLength;
    const fontLoadedReqs = profile.locale === "en" ? 0 : 1;
    if (fontLoadedBytes > profile.initialFonts.maxBytes) {
      addFailure(failures, {
        route,
        category: "fonts",
        file: FONT_PATH,
        metric: "rawBytes",
        actual: fontLoadedBytes,
        allowed: profile.initialFonts.maxBytes,
        message: `${route} font payload ${fontLoadedBytes} B exceeds ${profile.initialFonts.maxBytes} B`
      });
    }

    // Hero preload discipline
    const heroImagePreloads = parsed.preloads.filter((p) => p.as === "image" && p.fetchpriority === "high");
    if (profile.requireHeroImagePreload && heroImagePreloads.length < 1) {
      addFailure(failures, {
        route,
        category: "images",
        file: route,
        metric: "heroImagePreload",
        actual: 0,
        allowed: 1,
        message: `${route} missing <link rel="preload" as="image" fetchpriority="high">`
      });
    }

    // Images (eager vs lazy) & intrinsic dimensions
    const eagerImgs = [];
    const lazyImgs = [];
    for (const im of parsed.images) {
      if (budgets.deferredMediaPolicy.requireImageDimensions && (!im.hasWidth || !im.hasHeight)) {
        addFailure(failures, {
          route,
          category: "images",
          file: im.src,
          metric: "dimensions",
          actual: "missing width/height",
          allowed: "explicit width & height",
          message: `${route} image ${im.src} missing explicit width/height`
        });
      }
      const bare = im.src.split("?")[0];
      if (bare.startsWith("/assets/aistudio/") && !manifestPaths.has(bare)) {
        addFailure(failures, {
          route,
          category: "missing-asset",
          file: bare,
          metric: "manifestMembership",
          actual: "missing",
          allowed: "in pages-static-manifest.json",
          message: `${route} references unmanifested image ${bare}`
        });
      }
      if (bare.startsWith("/assets/faculty/") && !localFacultySizes.has(bare)) {
        addFailure(failures, {
          route,
          category: "missing-asset",
          file: bare,
          metric: "facultyAssetMembership",
          actual: "missing",
          allowed: "in cloudflare/site-v2/faculty-assets/",
          message: `${route} references missing faculty portrait asset ${bare}`
        });
      }
      if (budgets.deferredMediaPolicy.requireCampusShowcaseLazy && bare.startsWith("/assets/campus/") && im.loading !== "lazy") {
        addFailure(failures, {
          route,
          category: "deferred-resources",
          file: bare,
          metric: "loading",
          actual: im.loading,
          allowed: "lazy",
          message: `${route} campus showcase image ${bare} must be loading="lazy"`
        });
      }
      if (im.loading === "lazy") lazyImgs.push(im);
      else eagerImgs.push(im);
    }

    let workerImgBytes = 0;
    const workerImgReqs = new Set();
    const upstreamImgReqs = new Set();
    for (const im of eagerImgs) {
      const bare = im.src.split("?")[0];
      if (bare.startsWith("/__th/v2/") || bare.startsWith("/assets/campus/")) {
        if (!workerImgReqs.has(im.src)) {
          workerImgReqs.add(im.src);
          const a = await fetchWorkerAsset(im.src, true);
          if (a.status !== 200) {
            addFailure(failures, {
              route,
              category: "missing-asset",
              file: im.src,
              metric: "httpStatus",
              actual: a.status,
              allowed: 200,
              message: `${route} references missing image ${im.src}`
            });
          } else {
            workerImgBytes += a.measured.raw;
          }
        }
      } else if (bare.startsWith("/assets/")) {
        upstreamImgReqs.add(bare);
      }
    }

    if (workerImgReqs.size > profile.initialImagesWorkerOwned.maxEagerRequests) {
      addFailure(failures, {
        route,
        category: "images",
        file: [...workerImgReqs].join(", "),
        metric: "eagerWorkerImages",
        actual: workerImgReqs.size,
        allowed: profile.initialImagesWorkerOwned.maxEagerRequests,
        message: `${route} has ${workerImgReqs.size} eager Worker-owned images (allowed ${profile.initialImagesWorkerOwned.maxEagerRequests})`
      });
    }
    if (workerImgBytes > profile.initialImagesWorkerOwned.maxBytes) {
      addFailure(failures, {
        route,
        category: "images",
        file: [...workerImgReqs].join(", "),
        metric: "rawBytes",
        actual: workerImgBytes,
        allowed: profile.initialImagesWorkerOwned.maxBytes,
        message: `${route} eager Worker-owned images total ${workerImgBytes} B (allowed ${profile.initialImagesWorkerOwned.maxBytes} B)`
      });
    }
    if (upstreamImgReqs.size > profile.initialImagesUpstream.maxEagerRequests) {
      addFailure(failures, {
        route,
        category: "images",
        file: [...upstreamImgReqs].join(", "),
        metric: "eagerUpstreamImages",
        actual: upstreamImgReqs.size,
        allowed: profile.initialImagesUpstream.maxEagerRequests,
        message: `${route} has ${upstreamImgReqs.size} eager upstream images (allowed ${profile.initialImagesUpstream.maxEagerRequests})`
      });
    }

    let upstreamImgBytes = 0;
    let allUpstreamKnown = true;
    for (const bare of upstreamImgReqs) {
      if (stagedAssetSizes.has(bare)) upstreamImgBytes += stagedAssetSizes.get(bare);
      else if (localFacultySizes.has(bare)) upstreamImgBytes += localFacultySizes.get(bare);
      else {
        allUpstreamKnown = false;
        unmeasuredUpstream.add(bare);
      }
    }
    if (allUpstreamKnown && upstreamImgBytes > profile.initialImagesUpstream.maxBytes) {
      addFailure(failures, {
        route,
        category: "images",
        file: [...upstreamImgReqs].join(", "),
        metric: "upstreamRawBytes",
        actual: upstreamImgBytes,
        allowed: profile.initialImagesUpstream.maxBytes,
        message: `${route} eager upstream images total ${upstreamImgBytes} B (allowed ${profile.initialImagesUpstream.maxBytes} B)`
      });
    }

    // Videos & deferred resources
    for (const v of parsed.videos) {
      if (budgets.deferredMediaPolicy.requireVideoPreloadNone && v.preload !== "none") {
        addFailure(failures, {
          route,
          category: "deferred-resources",
          file: v.sources[0] || route,
          metric: "videoPreload",
          actual: v.preload || "(default)",
          allowed: "none",
          message: `${route} <video> must set preload="none"`
        });
      }
      for (const s of v.sources) {
        if (/^https?:\/\//i.test(s) && !allowedVideoHosts.has(new URL(s).hostname)) {
          addFailure(failures, {
            route,
            category: "deferred-resources",
            file: s,
            metric: "videoHostAllowlist",
            actual: new URL(s).hostname,
            allowed: [...allowedVideoHosts].join(", "),
            message: `${route} references unapproved video host ${s}`
          });
        }
      }
    }
    if (lazyImgs.length > profile.deferredResources.maxLazyImages) {
      addFailure(failures, {
        route,
        category: "deferred-resources",
        file: route,
        metric: "lazyImages",
        actual: lazyImgs.length,
        allowed: profile.deferredResources.maxLazyImages,
        message: `${route} has ${lazyImgs.length} lazy images (allowed ${profile.deferredResources.maxLazyImages})`
      });
    }
    if (parsed.videos.length > profile.deferredResources.maxVideos) {
      addFailure(failures, {
        route,
        category: "deferred-resources",
        file: route,
        metric: "videos",
        actual: parsed.videos.length,
        allowed: profile.deferredResources.maxVideos,
        message: `${route} has ${parsed.videos.length} videos (allowed ${profile.deferredResources.maxVideos})`
      });
    }

    // Total initial transfer (known first-party & vendored bytes; excludes lazy images & video!)
    const totalKnownGz = htmlBytes.gzip9 + cssSum.gzip9 + jsSum.gzip9 + fontLoadedBytes + workerImgBytes;
    const totalKnownBr = htmlBytes.brotli11 + cssSum.brotli11 + jsSum.brotli11 + fontLoadedBytes + workerImgBytes;
    if (totalKnownGz > profile.totalInitialTransferKnown.maxGzip9) {
      addFailure(failures, {
        route,
        category: "total-initial-transfer",
        file: profile.id,
        metric: "knownGzip9Bytes",
        actual: totalKnownGz,
        allowed: profile.totalInitialTransferKnown.maxGzip9,
        message: `${route} total known initial transfer (gzip-9) is ${totalKnownGz} B (allowed ${profile.totalInitialTransferKnown.maxGzip9} B)`
      });
    }
    if (totalKnownBr > profile.totalInitialTransferKnown.maxBrotli11) {
      addFailure(failures, {
        route,
        category: "total-initial-transfer",
        file: profile.id,
        metric: "knownBrotli11Bytes",
        actual: totalKnownBr,
        allowed: profile.totalInitialTransferKnown.maxBrotli11,
        message: `${route} total known initial transfer (Brotli-11) is ${totalKnownBr} B (allowed ${profile.totalInitialTransferKnown.maxBrotli11} B)`
      });
    }
    if (allUpstreamKnown) {
      const totalWithUpstreamBr = totalKnownBr + upstreamImgBytes;
      if (totalWithUpstreamBr > profile.totalInitialTransferWithUpstream.maxBrotli11) {
        addFailure(failures, {
          route,
          category: "total-initial-transfer",
          file: profile.id,
          metric: "withUpstreamBrotli11Bytes",
          actual: totalWithUpstreamBr,
          allowed: profile.totalInitialTransferWithUpstream.maxBrotli11,
          message: `${route} total initial transfer incl. upstream hero (Brotli-11) is ${totalWithUpstreamBr} B (allowed ${profile.totalInitialTransferWithUpstream.maxBrotli11} B)`
        });
      }
      profile.maxObserved.initialTransferWithUpstreamBrotli11 = Math.max(
        profile.maxObserved.initialTransferWithUpstreamBrotli11 ?? 0,
        totalWithUpstreamBr
      );
    }

    const mo = profile.maxObserved;
    mo.htmlRaw = Math.max(mo.htmlRaw, htmlBytes.raw);
    mo.htmlGzip9 = Math.max(mo.htmlGzip9, htmlBytes.gzip9);
    mo.htmlBrotli11 = Math.max(mo.htmlBrotli11, htmlBytes.brotli11);
    mo.cssBrotli11 = Math.max(mo.cssBrotli11, cssSum.brotli11);
    mo.jsBrotli11 = Math.max(mo.jsBrotli11, jsSum.brotli11);
    mo.jsRequests = Math.max(mo.jsRequests, seen1p.size);
    mo.fontsBytes = Math.max(mo.fontsBytes, fontLoadedBytes);
    mo.initialTransferKnownGzip9 = Math.max(mo.initialTransferKnownGzip9, totalKnownGz);
    if (totalKnownBr >= mo.initialTransferKnownBrotli11) {
      mo.initialTransferKnownBrotli11 = totalKnownBr;
      mo.worstRoute = route;
    }
    report.routesEvaluated++;
  }

  for (const p of compiledProfiles) {
    if (p.matched.length === 0 && !p.optionalWhenEmpty && !routesOverride) {
      addFailure(failures, {
        route: "(route-profile)",
        category: "route-profile",
        file: "performance-budgets.json",
        metric: "matchedRoutes",
        actual: 0,
        allowed: ">= 1",
        message: `Required route profile "${p.id}" (${p.pattern}) matched 0 routes`
      });
    }
    report.profileSummaries[p.id] = {
      matchedCount: p.matched.length,
      optionalWhenEmpty: Boolean(p.optionalWhenEmpty),
      maxObserved: p.maxObserved,
      limits: {
        htmlRaw: p.html.maxRaw,
        htmlBrotli11: p.html.maxBrotli11,
        initialCssBrotli11: p.initialCss.maxBrotli11,
        initialJsBrotli11: p.initialJs.maxBrotli11,
        initialFontsBytes: p.initialFonts.maxBytes,
        totalInitialTransferKnownBrotli11: p.totalInitialTransferKnown.maxBrotli11
      }
    };
  }

  report.unmeasuredUpstreamAssets = [...unmeasuredUpstream].sort();
  report.failures = failures;
  report.ok = failures.length === 0;
  return report;
}

function formatSummary(report) {
  const lines = [];
  lines.push(
    `TOEFL House Performance Budget Gate — ${report.ok ? "PASS" : "FAIL"} (${report.routesEvaluated} routes, stageReport=${report.stageReportUsed})`
  );
  lines.push("");
  lines.push("Legacy raw-byte guards (preserved, exclusive `<`):");
  for (const [k, v] of Object.entries(report.legacyGuards)) {
    lines.push(
      `  ${v.pass ? "OK  " : "FAIL"} ${k.padEnd(20)} ${String(v.actualBytes).padStart(7)} / <${v.maxBytesExclusive} B (headroom ${v.headroomBytes} B) [${v.file}]`
    );
  }
  lines.push("");
  lines.push("Server Worker (NOT downloaded by browsers):");
  for (const [k, v] of Object.entries(report.serverWorker)) {
    lines.push(
      `  ${k.padEnd(20)} raw=${v.measured.raw} (max ${v.max.raw})  gz9=${v.measured.gzip9} (max ${v.max.gzip9})  br11=${v.measured.brotli11} (max ${v.max.brotli11})`
    );
  }
  lines.push("");
  lines.push("Route profiles (max observed known initial transfer, Brotli-11, excl. lazy media):");
  for (const [id, s] of Object.entries(report.profileSummaries)) {
    if (s.matchedCount === 0) {
      lines.push(`  ${id.padEnd(22)} n= 0 (optional future-ready profile)`);
      continue;
    }
    const m = s.maxObserved;
    lines.push(
      `  ${id.padEnd(22)} n=${String(s.matchedCount).padStart(2)} htmlBr=${String(m.htmlBrotli11).padStart(5)}/${s.limits.htmlBrotli11}  jsBr=${String(m.jsBrotli11).padStart(4)}/${s.limits.initialJsBrotli11}  font=${String(m.fontsBytes).padStart(6)}  totalKnownBr=${String(m.initialTransferKnownBrotli11).padStart(6)}/${s.limits.totalInitialTransferKnownBrotli11}  (${m.worstRoute})`
    );
  }
  if (report.deploymentArtifact) {
    const d = report.deploymentArtifact;
    lines.push("");
    lines.push(
      `Deployment artifact: ${d.staticAssetCount} static assets (${d.staticAssetsBytes} B) + _worker.js (${d.workerBytes} B) = ${d.totalDeploymentBytes} / ${d.maxTotalDeploymentBytes} B`
    );
  } else if (report.unmeasuredUpstreamAssets.length) {
    lines.push("");
    lines.push(
      `Unmeasured upstream eager assets (pass --stage-report in CI to enforce): ${report.unmeasuredUpstreamAssets.join(", ")}`
    );
  }
  if (!report.ok) {
    lines.push("");
    lines.push(`FAILURES (${report.failures.length}):`);
    for (const f of report.failures) {
      lines.push(
        `  - route=${f.route} | category=${f.category} | file=${f.file} | metric=${f.metric} | actual=${f.actual} | allowed=${f.allowed}${f.delta !== null ? ` (delta +${f.delta})` : ""}`
      );
    }
  }
  return lines.join("\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const getArg = (flag) => {
    const idx = args.indexOf(flag);
    return idx >= 0 ? args[idx + 1] : null;
  };
  const stageReportPath = getArg("--stage-report");
  const outPath = getArg("--out");
  const wantJson = args.includes("--json");
  const report = await evaluatePerformanceBudgets({ stageReportPath });
  if (outPath) {
    await mkdir(path.dirname(path.resolve(outPath)), { recursive: true });
    await writeFile(outPath, JSON.stringify(report, null, 2) + "\n");
  }
  if (wantJson) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(formatSummary(report));
  }
  if (process.env.GITHUB_ACTIONS === "true") {
    if (report.deploymentArtifact) {
      console.log(
        `::notice title=Performance Budget Staged Summary::${JSON.stringify({
          ok: report.ok,
          ...report.deploymentArtifact,
          homepageEnWithUpstreamBr11: report.profileSummaries["homepage-en"]?.maxObserved?.initialTransferWithUpstreamBrotli11 ?? null
        })}`
      );
    }
    if (!report.ok) {
      for (const f of report.failures.slice(0, 20)) {
        console.log(
          `::error title=Performance Budget Failure (${f.category})::route=${f.route} file=${f.file} metric=${f.metric} actual=${f.actual} allowed=${f.allowed}`
        );
      }
    }
  }
  process.exit(report.ok ? 0 : 1);
}
