/**
 * Isolated Preview Mobile Lighthouse 13.6.0 Benchmark & Core Web Vitals Gate.
 *
 * Runs simulated mobile Lighthouse (`390x844`) against the isolated preview server
 * (`TOEFL_QA_BASE`, default `http://127.0.0.1:8788`) across English, Afghan Dari (`fa-AF`),
 * and Pashto (`ps-AF`) Home and Admissions pages, enforcing:
 * - Performance >= 95 across ALL 6 routes (including /fa/ and /ps/ RTL homepages)
 * - LCP <= 2,500 ms (<= 2.5 s) across ALL 6 routes
 * - Accessibility >= 98, Best Practices >= 95, CLS <= 0.05, TBT <= 200 ms
 * - Preview `noindex` isolation (`is-crawlable` === 0)
 * And compares directly against `TOEFL_BASELINE_BASE` (`origin/main`) under identical conditions.
 */
import assert from "node:assert/strict";
import lighthouse from "/tmp/toefl-lighthouse/node_modules/lighthouse/core/index.js";
import { launch as launchChrome } from "/tmp/toefl-lighthouse/node_modules/chrome-launcher/dist/chrome-launcher.js";
import { mkdir, writeFile } from "node:fs/promises";

const base = (process.env.TOEFL_QA_BASE || "http://127.0.0.1:8788").replace(/\/$/, "");
const baselineBase = (process.env.TOEFL_BASELINE_BASE || "").replace(/\/$/, "");
const minPerf = Number(process.env.MIN_PERF_SCORE || 95);
const maxLcpMs = Number(process.env.MAX_LCP_MS || 2500);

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

async function measureOnce(label, url) {
  const chrome = await launchChrome({
    chromePath: "/usr/bin/google-chrome",
    chromeFlags: ["--headless", "--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"]
  });
  try {
    const r = await lighthouse(url, {
      port: chrome.port,
      output: "json",
      logLevel: "error",
      onlyCategories: ["performance", "accessibility", "best-practices", "seo"],
      formFactor: "mobile",
      screenEmulation: { mobile: true, width: 390, height: 844, deviceScaleFactor: 1, disabled: false },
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
      fcpMs: Math.round(a["first-contentful-paint"]?.numericValue || 0),
      lcpMs: Math.round(a["largest-contentful-paint"]?.numericValue || 0),
      tbtMs: Math.round(a["total-blocking-time"]?.numericValue || 0),
      cls: Number((a["cumulative-layout-shift"]?.numericValue || 0).toFixed(4)),
      renderBlockingRequests: a["render-blocking-resources"]?.details?.items?.length ?? 0,
      lcpElement
    };
    return { label, url, scores, metrics, lhr: r.lhr };
  } finally {
    await chrome.kill();
  }
}

async function measureUrl(label, url) {
  let last = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    last = await measureOnce(label, url);
    if (last.metrics.fcpMs > 0 && last.metrics.lcpMs > 0) return last;
  }
  return last;
}

await mkdir("lighthouse-results", { recursive: true });

const baselineOutputs = [];
if (baselineBase) {
  for (const [label, path] of [
    ["baseline-home-en", "/"],
    ["baseline-home-fa", "/fa/"],
    ["baseline-home-ps", "/ps/"],
    ["baseline-admissions-en", "/admissions/"],
    ["baseline-admissions-fa", "/fa/admissions/"],
    ["baseline-admissions-ps", "/ps/admissions/"]
  ]) {
    const m = await measureUrl(label, baselineBase + path);
    baselineOutputs.push({ label: m.label, scores: m.scores, metrics: m.metrics });
  }
  console.log("::notice title=Baseline Main Lighthouse::" + JSON.stringify(baselineOutputs));
}

const targets = [
  ["home-en", base + "/"],
  ["home-fa", base + "/fa/"],
  ["home-ps", base + "/ps/"],
  ["admissions-en", base + "/admissions/"],
  ["admissions-fa", base + "/fa/admissions/"],
  ["admissions-ps", base + "/ps/admissions/"]
];

const measured = [];
const outputs = [];
for (const [label, url] of targets) {
  const m = await measureUrl(label, url);
  measured.push(m);
  const entry = {
    label,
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
      base,
      thresholds: { minPerf, maxLcpMs },
      baseline: baselineOutputs,
      targets: outputs
    },
    null,
    2
  )
);
console.log("::notice title=Isolated Preview Lighthouse::" + JSON.stringify(outputs));

for (const m of measured) {
  const { label } = m;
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
    m.scores.performance >= minPerf,
    `${label} mobile performance ${m.scores.performance} < ${minPerf} (LCP=${m.metrics.lcpMs}ms, element=${m.metrics.lcpElement})`
  );
  assert.ok(
    m.metrics.lcpMs <= maxLcpMs,
    `${label} LCP ${m.metrics.lcpMs}ms exceeded ${maxLcpMs}ms (element=${m.metrics.lcpElement})`
  );
  assert.ok(m.scores.accessibility >= 98, `${label} accessibility below 98: ${m.scores.accessibility}`);
  assert.ok(m.scores["best-practices"] >= 95, `${label} best-practices below 95: ${m.scores["best-practices"]}`);
  assert.ok(m.metrics.cls <= 0.05, `${label} CLS exceeded 0.05: ${m.metrics.cls}`);
  assert.ok(m.metrics.tbtMs <= 200, `${label} TBT exceeded 200ms: ${m.metrics.tbtMs}`);
}
