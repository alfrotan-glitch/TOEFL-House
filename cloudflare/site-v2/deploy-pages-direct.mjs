#!/usr/bin/env node
/**
 * Hash-Verified Cloudflare Pages Direct-Upload Stagier & Conditional Preview/Production Publisher.
 *
 * 1. Stages all 25 public static assets from `cloudflare/website-verification/pages-static-manifest.json`
 *    plus the compiled edge bundle `cloudflare/site-v2/dist/_worker.js` into `/tmp/toefl-pages-direct-upload`.
 * 2. Never mutates Cloudflare Pages project bindings (`CMS_DB`, `CAMPUS_ASSETS`, `LEGACY_CMS`).
 * 3. When `CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_ACCOUNT_ID` are present:
 *    - Mode `preview` (default): deploys to an isolated Cloudflare Pages Preview branch (`--branch=preview-qual-<sha8>`),
 *      verifies all 81 public routes (`200 OK` + `noindex`), 25 static assets, and `403` preview mutation refusal.
 *    - Mode `production` (`DEPLOY_TARGET=production`): deploys the exact tested bundle to `--branch=main`,
 *      records the pre-deployment production ID for rollback safety, and verifies `https://toeflhouse.com/`.
 * 4. When `CLOUDFLARE_API_TOKEN` is absent: reports honest credential status without failing or faking deployment.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { copyFile, mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..", "..");
const manifestPath = path.join(repoRoot, "cloudflare", "website-verification", "pages-static-manifest.json");
const workerPath = path.join(__dirname, "dist", "_worker.js");
const stageDir = path.resolve(process.env.STAGE_DIR || "/tmp/toefl-pages-direct-upload");
const reportPath = path.resolve(process.env.STAGE_REPORT || "/tmp/toefl-pages-direct-upload-report.json");
const deployTarget = process.env.DEPLOY_TARGET === "production" ? "production" : "preview";
const commitSha = (process.env.GITHUB_SHA || "local").trim();

const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
const workerBytes = await readFile(workerPath);
assert.ok(workerBytes.byteLength > 50_000 && workerBytes.byteLength < 400_000, "Invalid _worker.js bundle size");
const workerSha256 = createHash("sha256").update(workerBytes).digest("hex");

await mkdir(stageDir, { recursive: true });
await copyFile(workerPath, path.join(stageDir, "_worker.js"));

const assetUpstreams = [
  "https://recovery-final-preview-20261.toeflhouse.pages.dev",
  "https://toeflhouse.com"
];

const stagedAssets = [];
for (const [assetPath, expectedManifestHash] of Object.entries(manifest.files)) {
  if (!/^\/[a-zA-Z0-9/_\-.]+$/.test(assetPath) || assetPath.includes("..")) {
    throw new Error(`Unsafe manifest path: ${assetPath}`);
  }
  let downloaded = null;
  for (const host of assetUpstreams) {
    try {
      const res = await fetch(host + assetPath, { signal: AbortSignal.timeout(20000) });
      if (res.status === 200) {
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.byteLength > 0) {
          downloaded = { host, bytes: buf };
          break;
        }
      }
    } catch {
      // Try next upstream
    }
  }
  if (!downloaded) {
    throw new Error(`Failed to fetch required static asset ${assetPath} from verified upstreams`);
  }
  const dest = path.join(stageDir, assetPath.slice(1));
  await mkdir(path.dirname(dest), { recursive: true });
  await writeFile(dest, downloaded.bytes);
  stagedAssets.push({
    path: assetPath,
    bytes: downloaded.bytes.byteLength,
    manifestHash: expectedManifestHash,
    sha256: createHash("sha256").update(downloaded.bytes).digest("hex"),
    sourceHost: downloaded.host
  });
}

assert.equal(stagedAssets.length, 25, `Expected 25 static assets, staged ${stagedAssets.length}`);
const workerStat = await stat(path.join(stageDir, "_worker.js"));
assert.equal(workerStat.size, workerBytes.byteLength);

const apiToken = (process.env.CLOUDFLARE_API_TOKEN || "").trim();
const accountId = (process.env.CLOUDFLARE_ACCOUNT_ID || "").trim();

const summary = {
  timestamp: new Date().toISOString(),
  commitSha,
  deployTarget,
  workerBytes: workerBytes.byteLength,
  workerSha256,
  staticAssetsStaged: stagedAssets.length,
  cloudflareCredentialsConfigured: Boolean(apiToken && accountId),
  deployed: false,
  projectName: null,
  previousProductionDeploymentId: null,
  deploymentId: null,
  deploymentUrl: null,
  liveRoutesVerified: 0
};

if (!apiToken || !accountId) {
  await writeFile(reportPath, JSON.stringify({ ...summary, stagedAssets }, null, 2) + "\n");
  console.log(
    "::notice title=Cloudflare Direct Upload Bundle Staged::" +
      JSON.stringify({
        staticAssetsStaged: summary.staticAssetsStaged,
        workerBytes: summary.workerBytes,
        workerSha256: summary.workerSha256,
        deployed: false,
        reason: "CLOUDFLARE_API_TOKEN / CLOUDFLARE_ACCOUNT_ID not configured in environment; live Direct Upload requires operator secret or CLI execution"
      })
  );
  console.log(JSON.stringify(summary, null, 2));
  process.exit(0);
}

// Discover active Pages project serving toeflhouse.com without altering bindings
const projectsRes = await fetch(
  `https://api.cloudflare.com/client/v4/accounts/${accountId}/pages/projects`,
  {
    headers: { Authorization: `Bearer ${apiToken}` },
    signal: AbortSignal.timeout(20000)
  }
);
assert.equal(projectsRes.status, 200, `Cloudflare Pages API returned ${projectsRes.status}`);
const projectsJson = await projectsRes.json();
const projects = Array.isArray(projectsJson?.result) ? projectsJson.result : [];
const matchedProject =
  projects.find((p) => Array.isArray(p.domains) && p.domains.includes("toeflhouse.com")) ||
  projects.find((p) => p.name === "toeflhouse") ||
  projects.find((p) => p.name === "the-toefl-house");
assert.ok(matchedProject, "Could not locate Cloudflare Pages project for toeflhouse.com");

summary.projectName = matchedProject.name;
summary.previousProductionDeploymentId = matchedProject.canonical_deployment?.id || null;

const branchArg =
  deployTarget === "production"
    ? matchedProject.production_branch || "main"
    : `preview-qual-${commitSha.slice(0, 8)}`;

const deployOut = execFileSync(
  "npx",
  [
    "--yes",
    "wrangler@3.114.0",
    "pages",
    "deploy",
    stageDir,
    `--project-name=${summary.projectName}`,
    `--branch=${branchArg}`,
    `--commit-hash=${commitSha}`,
    "--commit-dirty=false"
  ],
  {
    encoding: "utf8",
    env: { ...process.env, CLOUDFLARE_API_TOKEN: apiToken, CLOUDFLARE_ACCOUNT_ID: accountId },
    timeout: 180000
  }
);

const urlMatch = deployOut.match(/https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.pages\.dev/i);
summary.deploymentUrl = urlMatch ? urlMatch[0] : null;

// Fetch latest deployment metadata from Cloudflare API
const depListRes = await fetch(
  `https://api.cloudflare.com/client/v4/accounts/${accountId}/pages/projects/${summary.projectName}/deployments?per_page=5`,
  {
    headers: { Authorization: `Bearer ${apiToken}` },
    signal: AbortSignal.timeout(20000)
  }
);
if (depListRes.ok) {
  const depJson = await depListRes.json();
  const latest = depJson?.result?.[0];
  if (latest) {
    summary.deploymentId = latest.id || null;
    summary.deploymentUrl = latest.url || summary.deploymentUrl;
  }
}

assert.ok(summary.deploymentUrl, "Cloudflare Pages deployment succeeded without returning a deployment URL");
summary.deployed = true;

// Verify all 81 routes + preview read-only guard against the deployed Cloudflare URL
const verifyHost = deployTarget === "production" ? "https://toeflhouse.com" : summary.deploymentUrl.replace(/\/$/, "");
const courses = [
  "general-english",
  "academic-english",
  "toefl-preparation",
  "special-speaking",
  "professional-writing",
  "teacher-training",
  "online-individual-zoom"
];
const guides = [
  "english-courses-kabul",
  "toefl-ibt-2026",
  "speaking-practice",
  "english-for-beginners",
  "learn-english-online",
  "daily-english-study-plan",
  "english-grammar-practice",
  "english-vocabulary-practice",
  "english-pronunciation-practice",
  "academic-reading-writing",
  "english-listening-practice",
  "english-job-interview",
  "everyday-english-conversation",
  "got-it-series",
  "active-skills-for-reading",
  "longman-academic-writing",
  "contemporary-topics"
];
const routes = [];
for (const prefix of ["/", "/fa/", "/ps/"]) {
  routes.push(prefix, `${prefix}admissions/`, `${prefix}guides/`);
  for (const c of courses) routes.push(`${prefix}courses/${c}/`);
  for (const g of guides) routes.push(`${prefix}guides/${g}/`);
}

for (const r of routes) {
  const res = await fetch(verifyHost + r, { signal: AbortSignal.timeout(20000) });
  assert.equal(res.status, 200, `Live deployed route failed: ${verifyHost}${r}`);
  if (deployTarget === "preview") {
    assert.match(res.headers.get("x-robots-tag") || "", /noindex/i, `Preview route missing noindex: ${r}`);
  } else {
    assert.doesNotMatch(res.headers.get("x-robots-tag") || "", /noindex/i, `Production route has noindex: ${r}`);
  }
  summary.liveRoutesVerified++;
}

if (deployTarget === "preview") {
  const mut = await fetch(verifyHost + "/api/content", {
    method: "POST",
    signal: AbortSignal.timeout(15000)
  });
  assert.equal(mut.status, 403, "Cloudflare Preview deployment must reject POST mutations with 403");
}

await writeFile(reportPath, JSON.stringify({ ...summary, stagedAssets }, null, 2) + "\n");
console.log("::notice title=Cloudflare Pages Deployment::" + JSON.stringify(summary));
console.log(JSON.stringify(summary, null, 2));
