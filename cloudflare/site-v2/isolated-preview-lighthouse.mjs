/**
 * Isolated Preview Mobile & Desktop Lighthouse 13.6.0 Benchmark & CWV Gate.
 *
 * Reads thresholds from `cloudflare/site-v2/performance-budgets.json` (single
 * source of truth) and audits the isolated preview server (`TOEFL_QA_BASE`,
 * default `http://127.0.0.1:8788`) across English, Afghan Dari (`fa-AF`), and
 * Pashto (`ps-AF`) routes covering Homepage, Course, Faculty hub, Guide article,
 * and Admissions — measuring simulated mobile (`mobileSlow4G`, 390x844) and
 * simulated desktop (`desktopDense4G`, 1350x940) separately.
 *
 * Also supports `CHROME_PATH` (default `/usr/bin/google-chrome`) and optional
 * `TOEFL_BASELINE_BASE` comparison against `origin/main` under identical conditions.
 *
 * Note: Lighthouse runs produce synthetic *lab* telemetry (using TBT as the lab
 * proxy for INP), not real-user CrUX/RUM p75 field data.
 */
import assert from "node:assert/strict";
import lighthouse from "/tmp/toefl-lighthouse/node_modules/lighthouse/core/index.js";
import * as lhConstants from "/tmp/toefl-lighthouse/node_modules/lighthouse/core/config/constants.js";
import { launch as launchChrome } from "/tmp/toefl-lighthouse/node_modules/chrome-launcher/dist/chrome-launcher.js";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const budgets = JSON.parse(await readFile(path.join(__dirname, "performance-budgets.json"), "utf8"));
const mobileGate = {
  ...budgets.coreWebVitals.labGates.mobile,
  ...(process.env.MIN_PERF_SCORE ? { minPerformance: Number(process.env.MIN_PERF_SCORE) } : {}),
  ...(process.env.MAX_LCP_MS ? { maxLcpMs: Number(process.env.MAX_LCP_MS) } : {})
};
const desktopGate = { ...budgets.coreWebVitals.labGates.desktop };

const base = (process.env.TOEFL_QA_BASE || "http://127.0.0.1:8788").replace(/\/$/, "");
const baselineBase = (process.env.TOEFL_BASELINE_BASE || "").replace(/\/$/, "");
const chromePath = process.env.CHROME_PATH || "/usr/bin/google-chrome";

function extractSnippet(obj) {
  if (!obj || typeof obj !== "object") return null;
  if (typeof obj.snippet === "string" && obj.snippet) return obj.snippet;
  if (typeof obj.nodeLabel === "string" && obj.nodeLabel && !obj.items) return obj.nodeLabel;
  for (const v of Object.values(obj)) {
    if (Array.isArray(v)) {
      for (const item of v) {
        const found = extractSnippet(item);
        if (found) return found;
      }
    } else if (v && typeof v === "object") {
      const found = extractSnippet(v);
      if (found) return found;
    }
  }
  return null;
}

async function measureOnce(label, url, device = "mobile") {
  const isDesktop = device === "desktop";
  const chrome = await launchChrome({
    chromePath,
    chromeFlags: ["--headless", "--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"]
  });
  try {
    const r = await lighthouse(url, {
      port: chrome.port,
      output: "json",
      logLevel: "error",
      onlyCategories: ["performance", "accessibility", "best-practices", "seo"],
      formFactor: isDesktop ? "desktop" : "mobile",
      screenEmulation: isDesktop
        ? lhConstants.screenEmulationMetrics.desktop
        : { mobile: true, width: 390, height: 844, deviceScaleFactor: 1, disabled: false },
      throttling: isDesktop ? lhConstants.throttling.desktopDense4G : lhConstants.throttling.mobileSlow4G,
      throttlingMethod: "simulate"
    });
    const a = r.lhr.audits;
    const cat = r.lhr.categories;
    assert.equal(a["http-status-code"]?.score, 1, "Non-200 status for " + url);
    const scores = Object.fromEntries(
      Object.entries(cat).map(([k, v]) => [k, Math.round((v.score || 0) * 100)])
    );
    const lcpElement =
      extractSnippet(a["lcp-breakdown-insight"]?.details) ||
      extractSnippet(a["largest-contentful-paint-element"]?.details);
    const metrics = {
      ttfbMs: Math.round(a["server-response-time"]?.numericValue || 0),
      fcpMs: Math.round(a["first-contentful-paint"]?.numericValue || 0),
      lcpMs: Math.round(a["largest-contentful-paint"]?.numericValue || 0),
      speedIndexMs: Math.round(a["speed-index"]?.numericValue || 0),
      tbtMs: Math.round(a["total-blocking-time"]?.numericValue || 0),
      cls: Number((a["cumulative-layout-shift"]?.numericValue || 0).toFixed(4)),
      transferBytes: Math.round(a["total-byte-weight"]?.numericValue || 0),
      requests: a["network-requests"]?.details?.items?.length ?? 0,
      renderBlockingRequests: a["render-blocking-resources"]?.details?.items?.length ?? 0,
      lcpElement
    };
    return { label, device, url, scores, metrics, lhr: r.lhr };
  } finally {
    await chrome.kill();
  }
}

async function measureUrl(label, url, device = "mobile") {
  let last = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    last = await measureOnce(label, url, device);
    if (last.metrics.fcpMs > 0 && last.metrics.lcpMs > 0) return last;
  }
  return last;
}

await mkdir("lighthouse-results", { recursive: true });

const baselineOutputs = [];
if (baselineBase) {
  for (const [label, routePath, device] of [
    ["baseline-home-en", "/", "mobile"],
    ["baseline-home-fa", "/fa/", "mobile"],
    ["baseline-home-ps", "/ps/", "mobile"],
    ["baseline-admissions-en", "/admissions/", "mobile"],
    ["baseline-admissions-fa", "/fa/admissions/", "mobile"],
    ["baseline-admissions-ps", "/ps/admissions/", "mobile"],
    ["baseline-course-fa", "/fa/courses/general-english/", "mobile"],
    ["baseline-faculty-fa", "/fa/faculty/", "mobile"]
  ]) {
    const m = await measureUrl(label, baselineBase + routePath, device);
    baselineOutputs.push({ label: m.label, device: m.device, scores: m.scores, metrics: m.metrics });
  }
  console.log("::notice title=Baseline Main Lighthouse::" + JSON.stringify(baselineOutputs));
}

const targets = [
  // Mobile (mobileSlow4G, 390x844) — all 5 route families across EN/FA/PS
  ["home-en", base + "/", "mobile"],
  ["home-fa", base + "/fa/", "mobile"],
  ["home-ps", base + "/ps/", "mobile"],
  ["admissions-en", base + "/admissions/", "mobile"],
  ["admissions-fa", base + "/fa/admissions/", "mobile"],
  ["admissions-ps", base + "/ps/admissions/", "mobile"],
  ["course-en", base + "/courses/general-english/", "mobile"],
  ["course-fa", base + "/fa/courses/general-english/", "mobile"],
  ["course-ps", base + "/ps/courses/general-english/", "mobile"],
  ["faculty-en", base + "/faculty/", "mobile"],
  ["faculty-fa", base + "/fa/faculty/", "mobile"],
  ["faculty-ps", base + "/ps/faculty/", "mobile"],
  ["guide-en", base + "/guides/toefl-ibt-2026/", "mobile"],
  ["guide-fa", base + "/fa/guides/toefl-ibt-2026/", "mobile"],
  ["guide-ps", base + "/ps/guides/toefl-ibt-2026/", "mobile"],
  // Desktop (desktopDense4G, 1350x940) — representative EN & RTL templates
  ["desktop-home-en", base + "/", "desktop"],
  ["desktop-home-fa", base + "/fa/", "desktop"],
  ["desktop-course-fa", base + "/fa/courses/general-english/", "desktop"],
  ["desktop-faculty-fa", base + "/fa/faculty/", "desktop"],
  ["desktop-admissions-en", base + "/admissions/", "desktop"]
];

const measured = [];
const outputs = [];
for (const [label, url, device] of targets) {
  const m = await measureUrl(label, url, device);
  measured.push(m);
  const entry = {
    label,
    device,
    url,
    scores: m.scores,
    metrics: m.metrics,
    previewNoindexVerified: m.lhr.audits["is-crawlable"]?.score === 0
  };
  outputs.push(entry);
  await writeFile(`lighthouse-results/preview-${label}.json`, JSON.stringify(m.lhr));
  console.log(JSON.stringify(entry));
}

await writeFile(
  "lighthouse-results/isolated-preview-summary.json",
  JSON.stringify(
    {
      measuredAt: new Date().toISOString(),
      methodology: "synthetic-lab (not real-user CrUX/RUM field data; TBT is lab proxy for INP)",
      base,
      thresholds: { mobile: mobileGate, desktop: desktopGate },
      baseline: baselineOutputs,
      targets: outputs
    },
    null,
    2
  )
);
console.log("::notice title=Isolated Preview Lighthouse::" + JSON.stringify(outputs));

for (const m of measured) {
  const { label, device } = m;
  const gate = device === "desktop" ? desktopGate : mobileGate;
  const a = m.lhr.audits;
  const seoContentAudits = [
    "document-title",
    "meta-description",
    "html-has-lang",
    "html-lang-valid",
    "hreflang",
    "image-alt",
    "link-text"
  ];
  for (const auditId of seoContentAudits) {
    if (a[auditId] && a[auditId].score !== null) {
      assert.equal(a[auditId].score, 1, `${label} failed SEO audit ${auditId}`);
    }
  }
  assert.equal(a["is-crawlable"]?.score, 0, `${label} preview host must enforce noindex isolation`);
  assert.ok(
    m.scores.performance >= gate.minPerformance,
    `${label} (${device}) performance ${m.scores.performance} < ${gate.minPerformance} (LCP=${m.metrics.lcpMs}ms, element=${m.metrics.lcpElement})`
  );
  assert.ok(
    m.metrics.lcpMs <= gate.maxLcpMs,
    `${label} (${device}) LCP ${m.metrics.lcpMs}ms exceeded ${gate.maxLcpMs}ms (element=${m.metrics.lcpElement})`
  );
  assert.ok(
    m.scores.accessibility >= gate.minAccessibility,
    `${label} (${device}) accessibility below ${gate.minAccessibility}: ${m.scores.accessibility}`
  );
  assert.ok(
    m.scores["best-practices"] >= gate.minBestPractices,
    `${label} (${device}) best-practices below ${gate.minBestPractices}: ${m.scores["best-practices"]}`
  );
  assert.ok(m.metrics.cls <= gate.maxCls, `${label} (${device}) CLS exceeded ${gate.maxCls}: ${m.metrics.cls}`);
  assert.ok(m.metrics.tbtMs <= gate.maxTbtMs, `${label} (${device}) TBT exceeded ${gate.maxTbtMs}ms: ${m.metrics.tbtMs}`);
}
