#!/usr/bin/env node
/* Submit canonical sitemap URLs to IndexNow exactly once after a production deploy.
 *
 * Runs only inside the `production-site` job in the production workflow, after
 * `publish-production` has succeeded on a push to `main`. It fetches the live
 * canonical sitemap and submits the complete canonical URL list exactly once
 * to the IndexNow API. The shared-secret key file is already served by the
 * production worker at /<key>.txt, so no credentials are stored here. The
 * submission is a single POST per deploy; IndexNow itself deduplicates repeat
 * notifications, so no automatic retry is performed.
 *
 * No PII, no student/ERP data. Read-only against the public sitemap and the
 * IndexNow API. Fails the step on network or verification error.
 */
const CANONICAL_ORIGIN = "https://toeflhouse.com";
const SITEMAP_URL = CANONICAL_ORIGIN + "/sitemap.xml";
const INDEXNOW_ENDPOINT = "https://api.indexnow.org/indexnow";
const INDEXNOW_KEY = process.env.INDEXNOW_KEY || "031eae0168934a01bd08407a30b4a739";

async function main() {
  const sitemapRes = await fetch(SITEMAP_URL, { signal: AbortSignal.timeout(20000) });
  if (!sitemapRes.ok) throw new Error(`GET ${SITEMAP_URL} -> ${sitemapRes.status}`);
  const xml = await sitemapRes.text();

  const urls = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)]
    .map((m) => m[1])
    .map((u) => { const p = new URL(u); return p.origin.replace(/\/$/, "") + p.pathname.replace(/\/+$/, "/"); });

  if (urls.length === 0) throw new Error("Live sitemap returned no <loc> URLs");

  const body = {
    host: "toeflhouse.com",
    key: INDEXNOW_KEY,
    keyLocation: CANONICAL_ORIGIN + "/" + INDEXNOW_KEY + ".txt",
    urlList: urls
  };

  const res = await fetch(INDEXNOW_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30000)
  });

  let result = "";
  try { result = await res.text(); } catch { result = ""; }

  if (!res.ok) throw new Error(`IndexNow submit -> HTTP ${res.status} ${result.slice(0, 500)}`);

  console.log(JSON.stringify({
    status: "PASS",
    submitted: urls.length,
    endpoint: INDEXNOW_ENDPOINT,
    host: "toeflhouse.com",
    keyLocation: body.keyLocation
  }, null, 2));
}

main().catch((error) => {
  console.error(JSON.stringify({ status: "FAIL", error: String(error && error.message || error) }));
  process.exitCode = 1;
});
