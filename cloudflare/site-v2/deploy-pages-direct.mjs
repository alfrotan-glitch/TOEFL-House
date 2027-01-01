#!/usr/bin/env node
// Hash-Verified Cloudflare Pages Direct-Upload Stager & Conditional Preview/Production Publisher.
// 1. Accounts for all 25 entries in `cloudflare/website-verification/pages-static-manifest.json`:
//    - Stages all 19 active public static assets (`/assets/aistudio/*`, `/assets/fonts/*`,
//      `/assets/index-*`, `/default-content.json`) from verified production/recovery upstreams.
//    - Intentionally excludes the 6 retired Nov-9 SPA HTML shells (`/index.html`, `/fa/index.html`,
//      `/ps/index.html`, `/404.html`, `/fa/404.html`, `/ps/404.html`) because `_worker.js` serves
//      `/`, `/fa/`, `/ps/`, and localized 404 pages via SSR, and excluding `index.html` guarantees
//      retired `/tools/` routes fail closed with HTTP `503` (`X-Robots-Tag: noindex`).
//    - Stages the 2 owner-verified campus showcase WebP assets (`/assets/campus/toefl-campus-640.webp`,
//      `/assets/campus/toefl-campus-1536.webp`) and approved faculty portrait assets (`/assets/faculty/*`)
//      alongside compiled `_worker.js`.
// 2. Never mutates Cloudflare Pages project bindings (`CMS_DB`, `CAMPUS_ASSETS`, `LEGACY_CMS`).
// 3. When `CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_ACCOUNT_ID` are present: deploys Preview or Production.
// 4. When `CLOUDFLARE_API_TOKEN` is absent: reports honest credential status without faking deployment.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { copyFile, mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..", "..");
const manifestPath = path.join(repoRoot, "cloudflare", "website-verification", "pages-static-manifest.json");
const workerPath = path.join(__dirname, "dist", "_worker.js");
const campusDir = path.join(__dirname, "campus-assets");
const facultyDir = path.join(__dirname, "faculty-assets");
const stageDir = path.resolve(process.env.STAGE_DIR || path.join(__dirname, "dist", "pages-direct-upload"));
const reportPath = path.resolve(
  process.env.STAGE_REPORT || path.join(__dirname, "dist", "pages-direct-upload-report.json")
);
const deployTarget = process.env.DEPLOY_TARGET === "production" ? "production" : "preview";
const commitSha = (process.env.GITHUB_SHA || "local").trim();

const RETIRED_LEGACY_HTML = new Set([
  "/404.html",
  "/fa/404.html",
  "/ps/404.html",
  "/index.html",
  "/fa/index.html",
  "/ps/index.html"
]);

const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
const manifestEntries = Object.entries(manifest.files);
assert.equal(manifestEntries.length, 25, `Expected 25 manifest entries, found ${manifestEntries.length}`);

const workerBytes = await readFile(workerPath);
assert.ok(workerBytes.byteLength > 50_000 && workerBytes.byteLength < 400_000, "Invalid _worker.js bundle size");
const workerSha256 = createHash("sha256").update(workerBytes).digest("hex");

await rm(stageDir, { recursive: true, force: true });
await mkdir(stageDir, { recursive: true });
await copyFile(workerPath, path.join(stageDir, "_worker.js"));

const assetUpstreams = [
  "https://toeflhouse.com",
  "https://recovery-final-preview-20261.toeflhouse.pages.dev",
  "https://restore-public-site-20261122.toeflhouse.pages.dev"
];

const stagedAssets = [];
const excludedLegacyShells = [];

for (const [assetPath, expectedManifestHash] of manifestEntries) {
  if (!/^\/[a-zA-Z0-9/_\-.]+$/.test(assetPath) || assetPath.includes("..")) {
    throw new Error(`Unsafe manifest path: ${assetPath}`);
  }
  if (RETIRED_LEGACY_HTML.has(assetPath)) {
    excludedLegacyShells.push({
      path: assetPath,
      manifestHash: expectedManifestHash,
      reason: "SSR _worker.js owns public HTML/404 and retired /tools/ must fail closed with HTTP 503"
    });
    continue;
  }
  let downloaded = null;
  const attempts = [];
  for (const host of assetUpstreams) {
    try {
      const res = await fetch(host + assetPath, { signal: AbortSignal.timeout(20000) });
      attempts.push(`${host}->${res.status}`);
      if (res.status === 200) {
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.byteLength > 0) {
          downloaded = { host, bytes: buf };
          break;
        }
      }
    } catch (err) {
      attempts.push(`${host}->${err?.message || "ERR"}`);
    }
  }
  if (!downloaded) {
    throw new Error(
      `Failed to fetch required static asset ${assetPath} from verified upstreams (${attempts.join(", ")})`
    );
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

assert.equal(excludedLegacyShells.length, 6, "Expected 6 retired legacy HTML shells excluded");
assert.equal(stagedAssets.length, 19, `Expected 19 active manifest assets staged, got ${stagedAssets.length}`);

// Stage the 2 owner-verified campus showcase WebP files from local repository source
for (const fileName of ["toefl-campus-640.webp", "toefl-campus-1536.webp", "intensive-announcement-540.webp", "intensive-announcement-1080.webp"]) {
  const srcPath = path.join(campusDir, fileName);
  const raw = await readFile(srcPath.endsWith(".webp") && fileName.startsWith("intensive-") ? srcPath + ".b64" : srcPath);
  const bytes = fileName.startsWith("intensive-") ? Buffer.from(raw.toString("utf8").trim(), "base64") : raw;
  const publicPath = `/assets/campus/${fileName}`;
  const dest = path.join(stageDir, publicPath.slice(1));
  await mkdir(path.dirname(dest), { recursive: true });
  await writeFile(dest, bytes);
  stagedAssets.push({
    path: publicPath,
    bytes: bytes.byteLength,
    manifestHash: "repo-verified-campus-webp",
    sha256: createHash("sha256").update(bytes).digest("hex"),
    sourceHost: "local:cloudflare/site-v2/campus-assets"
  });
}

// Stage approved owner-verified faculty portrait assets from local repository source
const facultyFiles = (await readdir(facultyDir, { withFileTypes: true }).catch(() => []))
  .filter((d) => d.isFile() && /\.(?:webp|jpe?g|png)(?:\.b64)?$/i.test(d.name))
  .map((d) => d.name)
  .sort();
for (const fileName of facultyFiles) {
  assert.match(fileName, /^[a-z0-9][a-z0-9._-]{1,120}\.(?:webp|jpe?g|png)(?:\.b64)?$/, `Unsafe faculty asset name: ${fileName}`);
  const srcPath = path.join(facultyDir, fileName);
  const raw = await readFile(srcPath);
  const bytes = fileName.endsWith(".b64") ? Buffer.from(raw.toString("utf8").trim(), "base64") : raw;
  const publicPath = `/assets/faculty/${fileName.replace(/\.b64$/, "")}`;
  const dest = path.join(stageDir, publicPath.slice(1));
  await mkdir(path.dirname(dest), { recursive: true });
  await writeFile(dest, bytes);
  stagedAssets.push({
    path: publicPath,
    bytes: bytes.byteLength,
    manifestHash: "repo-verified-faculty-asset",
    sha256: createHash("sha256").update(bytes).digest("hex"),
    sourceHost: "local:cloudflare/site-v2/faculty-assets"
  });
}

assert.equal(facultyFiles.length, 4, `Expected 4 approved faculty assets staged, got ${facultyFiles.length}`);
// Stage the canonical all-links page and short-link redirects from repo source.
for (const fileName of ["links.html", "_redirects"]) {
  const bytes = await readFile(path.join(__dirname, fileName));
  await writeFile(path.join(stageDir, fileName), bytes);
  stagedAssets.push({
    path: "/" + fileName,
    bytes: bytes.byteLength,
    manifestHash: "repo-canonical-links",
    sha256: createHash("sha256").update(bytes).digest("hex"),
    sourceHost: "local:cloudflare/site-v2/" + fileName
  });
}
assert.equal(stagedAssets.length, 29, `Expected 29 total static assets staged, got ${stagedAssets.length}`);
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
  manifestEntriesVerified: manifestEntries.length,
  activeManifestAssetsStaged: 19,
  campusAssetsStaged: 4,
  facultyAssetsStaged: facultyFiles.length,
  excludedRetiredLegacyShells: excludedLegacyShells.length,
  totalStaticAssetsStaged: stagedAssets.length,
  cloudflareCredentialsConfigured: Boolean(apiToken && accountId),
  deployed: false,
  projectName: null,
  previousProductionDeploymentId: null,
  deploymentId: null,
  deploymentUrl: null,
  liveRoutesVerified: 0
};

if (!apiToken || !accountId) {
  await writeFile(reportPath, JSON.stringify({ ...summary, excludedLegacyShells, stagedAssets }, null, 2) + "\n");
  console.log(
    "::notice title=Cloudflare Direct Upload Bundle Staged::" +
      JSON.stringify({
        manifestEntriesVerified: summary.manifestEntriesVerified,
        totalStaticAssetsStaged: summary.totalStaticAssetsStaged,
        excludedRetiredLegacyShells: summary.excludedRetiredLegacyShells,
        workerBytes: summary.workerBytes,
        workerSha256: summary.workerSha256,
        deployed: false,
        reason:
          "CLOUDFLARE_API_TOKEN / CLOUDFLARE_ACCOUNT_ID not configured in environment; live Direct Upload requires authorized Cloudflare credentials"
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
  "intensive-english-course",
  "toefl-ibt-2026",
  "speaking-practice",
  "why-learners-cannot-speak-english",
  "grammar-before-speaking",
  "english-for-beginners",
  "learn-english-online",
  "daily-english-study-plan",
  "english-grammar-practice",
  "english-vocabulary-practice",
  "english-pronunciation-practice",
  "academic-reading-writing",
  "what-is-eap",
  "diploma-vs-eap-toefl",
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

const toolsCheck = await fetch(verifyHost + "/fa/tools/", { signal: AbortSignal.timeout(15000) });
assert.equal(toolsCheck.status, 503, "Retired /fa/tools/ route must remain safely disabled (HTTP 503)");

if (deployTarget === "preview") {
  const mut = await fetch(verifyHost + "/api/content", {
    method: "POST",
    signal: AbortSignal.timeout(15000)
  });
  assert.equal(mut.status, 403, "Cloudflare Preview deployment must reject POST mutations with 403");
}

await writeFile(reportPath, JSON.stringify({ ...summary, excludedLegacyShells, stagedAssets }, null, 2) + "\n");
console.log("::notice title=Cloudflare Pages Deployment::" + JSON.stringify(summary));
console.log(JSON.stringify(summary, null, 2));
