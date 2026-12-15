#!/usr/bin/env node
/**
 * Interleaved HTTP Response-Time & Transfer Comparison (Baseline vs Candidate).
 *
 * Replaces legacy hardcoded `*.the-toefl-house.pages.dev` URLs with explicit
 * environment-configured origins. Defaults baseline to `https://toeflhouse.com`
 * and requires `TOEFL_PERF_CANDIDATE` (e.g. an immutable preview URL or
 * `http://127.0.0.1:8788`) instead of silently probing an obsolete deployment.
 *
 * Usage:
 *   TOEFL_PERF_CANDIDATE=http://127.0.0.1:8788 node cloudflare/pages-edge/performance.mjs
 */
const baseline = (process.env.TOEFL_PERF_BASELINE || "https://toeflhouse.com").replace(/\/$/, "");
const candidate = (process.env.TOEFL_PERF_CANDIDATE || "").replace(/\/$/, "");
const rounds = Math.max(2, Math.min(10, Number(process.env.TOEFL_PERF_ROUNDS || 4)));

if (!candidate) {
  console.error(
    "Set TOEFL_PERF_CANDIDATE (and optionally TOEFL_PERF_BASELINE, default https://toeflhouse.com) to run this comparison."
  );
  process.exit(2);
}

const hosts = { baseline, candidate };
const paths = [
  "/",
  "/fa/",
  "/ps/",
  "/courses/general-english/",
  "/fa/courses/general-english/",
  "/faculty/",
  "/guides/toefl-ibt-2026/",
  "/admissions/",
  "/fa/admissions/"
];

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

const results = [];
for (const p of paths) {
  const samples = { baseline: [], candidate: [] };
  const meta = { baseline: null, candidate: null };
  for (let i = 0; i < rounds; i++) {
    for (const kind of i % 2 ? ["candidate", "baseline"] : ["baseline", "candidate"]) {
      const started = performance.now();
      try {
        const res = await fetch(hosts[kind] + p, {
          headers: { "Accept-Encoding": "br, gzip" },
          signal: AbortSignal.timeout(10000)
        });
        const ttfbMs = Math.round(performance.now() - started);
        const body = await res.arrayBuffer();
        const totalMs = Math.round(performance.now() - started);
        if (!res.ok) throw new Error(`${kind} ${p} HTTP ${res.status}`);
        samples[kind].push({ ttfbMs, totalMs });
        meta[kind] = {
          contentEncoding: res.headers.get("content-encoding") || "identity",
          contentLengthHeader: res.headers.get("content-length") ? Number(res.headers.get("content-length")) : null,
          decodedBytes: body.byteLength,
          cacheControl: res.headers.get("cache-control") || ""
        };
      } catch (error) {
        console.warn(JSON.stringify({ path: p, kind, error: String(error) }));
      }
    }
  }
  if (samples.baseline.length < 2 || samples.candidate.length < 2) {
    console.log(JSON.stringify({ path: p, warning: "Too few successful samples", samples }));
    continue;
  }
  const baseTtfb = median(samples.baseline.map((s) => s.ttfbMs));
  const candTtfb = median(samples.candidate.map((s) => s.ttfbMs));
  const baseTotal = median(samples.baseline.map((s) => s.totalMs));
  const candTotal = median(samples.candidate.map((s) => s.totalMs));
  const result = {
    path: p,
    baselineMedianTtfbMs: baseTtfb,
    candidateMedianTtfbMs: candTtfb,
    deltaTtfbMs: candTtfb - baseTtfb,
    baselineMedianTotalMs: baseTotal,
    candidateMedianTotalMs: candTotal,
    deltaTotalMs: candTotal - baseTotal,
    meta
  };
  results.push(result);
  console.log(JSON.stringify(result));
}

console.log(JSON.stringify({ baseline, candidate, rounds, measuredPaths: results.length }, null, 2));
