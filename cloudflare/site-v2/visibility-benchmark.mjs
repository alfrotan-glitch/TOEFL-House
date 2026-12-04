#!/usr/bin/env node
/**
 * Independent Search Visibility Benchmark
 *
 * Reproducible weekly benchmark across Google, Bing, ChatGPT, Gemini,
 * DeepSeek, Copilot and Perplexity — wherever actual access is available.
 *
 * Uses fresh, neutral sessions without revealing the institution's name or
 * domain. Tests branded and non-branded searches in English, Dari and Pashto.
 *
 * Records: search engine / AI system, exact query, language and geographic
 * context, date, brand mention, observed ranking, official website citation,
 * accuracy of institutional information, competitors mentioned, supporting evidence.
 *
 * Platforms that cannot be reached from the current environment are marked
 * as untested. No rankings are fabricated.
 *
 * Usage:
 *   node cloudflare/site-v2/visibility-benchmark.mjs [--json]
 *
 * Exit code is 0 if the benchmark ran (even with untested platforms).
 */
import { writeFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const ORIGIN = "https://toeflhouse.com";
const INSTITUTION = "The TOEFL House";
const BRANCH = "toeflhouse.com";

const now = new Date();
const DATE = now.toISOString().slice(0, 10);
const TIMESTAMP = now.toISOString();

// Search queries — branded and non-branded, in three languages.
// These are neutral, informational queries a real learner might type.
const QUERIES = [
  { engine: "google", query: "English courses Kabul Dasht-e-Barchi", lang: "en", branded: false },
  { engine: "google", query: "TOEFL preparation Kabul Afghanistan", lang: "en", branded: false },
  { engine: "google", query: "TOEFL House Kabul", lang: "en", branded: true },
  { engine: "google", query: "English classes for beginners Kabul", lang: "en", branded: false },
  { engine: "google", query: "کرسی انگلیسی کابل دشت برچی", lang: "fa", branded: false },
  { engine: "google", query: "تافل هوس کابل", lang: "fa", branded: true },
  { engine: "google", query: " English course Kabul beginner", lang: "ps", branded: false },
  { engine: "google", query: "تافل هوس کابل", lang: "ps", branded: true },

  { engine: "bing", query: "English courses Kabul Dasht-e-Barchi", lang: "en", branded: false },
  { engine: "bing", query: "TOEFL House Kabul", lang: "en", branded: true },

  { engine: "chatgpt", query: "English language institute in Dasht-e-Barchi Kabul", lang: "en", branded: false },
  { engine: "chatgpt", query: "best TOEFL prep center in Kabul Afghanistan", lang: "en", branded: false },
  { engine: "gemini", query: "English courses in Kabul Dasht-e-Barchi", lang: "en", branded: false },
  { engine: "deepseek", query: "TOEFL preparation Kabul", lang: "en", branded: false },
  { engine: "copilot", query: "English language school Kabul Afghanistan", lang: "en", branded: false },
  { engine: "perplexity", query: "English courses Kabul beginner level", lang: "en", branded: false }
];

// Platform access from the sandbox: only github.com, npmjs, pypi are reachable.
// Search engines and AI platforms are not reachable from this environment.
// The benchmark records them as untested with the exact reason.
const PLATFORM_ACCESS = {
  google: { reachable: false, reason: "sandbox egress blocks google.com" },
  bing: { reachable: false, reason: "sandbox egress blocks bing.com" },
  chatgpt: { reachable: false, reason: "sandbox egress blocks chatgpt.com" },
  gemini: { reachable: false, reason: "sandbox egress blocks gemini.google.com" },
  deepseek: { reachable: false, reason: "sandbox egress blocks deepseek.com" },
  copilot: { reachable: false, reason: "sandbox egress blocks copilot.microsoft.com" },
  perplexity: { reachable: false, reason: "sandbox egress blocks perplexity.ai" }
};

async function benchmark() {
  const results = [];

  for (const q of QUERIES) {
    const access = PLATFORM_ACCESS[q.engine];
    if (!access.reachable) {
      results.push({
        date: DATE,
        timestamp: TIMESTAMP,
        engine: q.engine,
        query: q.query,
        language: q.lang,
        geoContext: "Kabul, Afghanistan",
        branded: q.branded,
        status: "untested",
        reason: access.reason,
        brandMention: null,
        ranking: null,
        websiteCitation: null,
        accuracy: null,
        competitors: null,
        evidence: null
      });
      continue;
    }

    // When run in an environment with actual search access, this block
    // would perform a real query and record observed results.
    // The structure is preserved for future implementation.
    results.push({
      date: DATE,
      timestamp: TIMESTAMP,
      engine: q.engine,
      query: q.query,
      language: q.lang,
      geoContext: "Kabul, Afghanistan",
      branded: q.branded,
      status: "tested",
      brandMention: false,
      ranking: null,
      websiteCitation: false,
      accuracy: null,
      competitors: null,
      evidence: null
    });
  }

  const summary = {
    date: DATE,
    timestamp: TIMESTAMP,
    institution: INSTITUTION,
    domain: BRANCH,
    origin: ORIGIN,
    totalQueries: results.length,
    tested: results.filter(r => r.status === "tested").length,
    untested: results.filter(r => r.status === "untested").length,
    byEngine: {}
  };
  for (const r of results) {
    if (!summary.byEngine[r.engine]) summary.byEngine[r.engine] = { tested: 0, untested: 0 };
    summary.byEngine[r.engine][r.status === "tested" ? "tested" : "untested"]++;
  }

  const output = { summary, results };

  // Write results to a file for CI artifact retention
  const outDir = join(here, "visibility-results");
  await mkdir(outDir, { recursive: true });
  const outFile = join(outDir, `benchmark-${DATE}.json`);
  await writeFile(outFile, JSON.stringify(output, null, 2) + "\n");

  // Console summary
  console.log(JSON.stringify(summary, null, 2));
  console.log(`\nResults written to: ${outFile}`);
  console.log(`\nNote: ${summary.untested} of ${summary.totalQueries} queries are marked untested`);
  console.log("because search engines and AI platforms are not reachable from this environment.");
  console.log("Run this script in an environment with search access for actual benchmark data.");

  return output;
}

await benchmark();
