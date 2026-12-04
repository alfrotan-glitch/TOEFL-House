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
 *   node cloudflare/site-v2/visibility-benchmark.mjs [--evidence=/path/to/evidence.json]
 *
 * Exit code is 0 if the benchmark ran (even with untested platforms).
 */
import { writeFile, mkdir, readFile } from "node:fs/promises";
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
  { engine: "google", query: "کورس انگلیسی کابل دشت برچی", lang: "fa", branded: false },
  { engine: "google", query: "تافل هوس کابل", lang: "fa", branded: true },
  { engine: "google", query: "په کابل کې د پیل کوونکو لپاره د انګلیسي کورس", lang: "ps", branded: false },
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

// Optional evidence is collected externally through supported search interfaces or manual checks.
// No evidence means untested, never a negative ranking result.
const evidenceArg = process.argv.find(arg => arg.startsWith("--evidence="));
const supplied = evidenceArg ? JSON.parse(await readFile(evidenceArg.slice("--evidence=".length), "utf8")) : [];
if (!Array.isArray(supplied)) throw Error("Evidence must be an array");

function evidenceFor(q) {
  const matches = supplied.filter(e => e.engine === q.engine && e.query === q.query && e.language === q.lang);
  if (matches.length > 1) throw Error("Duplicate evidence for " + q.engine + ": " + q.query);
  const e = matches[0];
  if (!e) return null;
  if (typeof e.timestamp !== "string" || !Number.isFinite(Date.parse(e.timestamp)) ||
      typeof e.geoContext !== "string" || !e.geoContext.trim() ||
      typeof e.evidence !== "string" || !e.evidence.trim() ||
      typeof e.brandMention !== "boolean" ||
      !(e.websiteCitation === null || typeof e.websiteCitation === "string") ||
      !(e.ranking === null || (Number.isInteger(e.ranking) && e.ranking > 0))) {
    throw Error("Incomplete observed evidence for " + q.engine + ": " + q.query);
  }
  return e;
}

async function benchmark() {
  const results = [];
  for (const q of QUERIES) {
    const e = evidenceFor(q);
    results.push({
      date: e ? new Date(e.timestamp).toISOString().slice(0, 10) : DATE,
      timestamp: e ? e.timestamp : TIMESTAMP,
      engine: q.engine, query: q.query, language: q.lang,
      geoContext: e ? e.geoContext : null, branded: q.branded,
      status: e ? "tested" : "untested",
      reason: e ? null : "No observed search evidence supplied for this query",
      brandMention: e ? e.brandMention : null,
      ranking: e ? e.ranking : null,
      websiteCitation: e ? e.websiteCitation : null,
      accuracy: e ? (e.accuracy ?? null) : null,
      competitors: e ? (e.competitors ?? null) : null,
      evidence: e ? e.evidence : null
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
  console.log("because no observed evidence was supplied for those queries.");
  console.log("Supply actual observations using --evidence=/path/to/evidence.json; report generation is not a search measurement.");

  return output;
}

await benchmark();
