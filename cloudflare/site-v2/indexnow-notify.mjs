#!/usr/bin/env node
// Operator-only IndexNow notification after verified production release.
// Modes:
//   No arguments        -> full-sitemap mode: submits all canonical sitemap URLs (post-deploy).
//   Explicit URL args    -> changed-URL mode: validates each URL against the live sitemap,
//                           then submits only those that match.
// Distinguishes successful submission from actual indexing — acceptance by IndexNow
// means the notification was received, not that pages are indexed.
import { pathToFileURL } from "node:url";
const ORIGIN = "https://toeflhouse.com";
const ENDPOINT = "https://api.indexnow.org/indexnow";
const KEY = "031eae0168934a01bd08407a30b4a739";

export function selectChangedUrls(requested, xml) {
  if (!Array.isArray(requested) || !requested.length) throw Error("Explicit changed canonical URLs required");
  const sitemap = new Set([...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]));
  if (!sitemap.size) throw Error("Empty live sitemap");
  const selected = new Set();
  for (const value of requested) {
    const u = new URL(value);
    if (u.origin !== ORIGIN || u.username || u.password || u.search || u.hash ||
        u.href !== value || !u.pathname.endsWith("/") || !sitemap.has(value)) throw Error("URL is not an exact live canonical sitemap entry");
    selected.add(value);
  }
  return [...selected];
}

export function selectAllSitemapUrls(xml) {
  const sitemap = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
  if (!sitemap.length) throw Error("Empty live sitemap");
  return selectChangedUrls(sitemap, xml);
}

async function fetchSitemap(fetchImpl) {
  const res = await fetchImpl(ORIGIN + "/sitemap.xml", { redirect: "error", signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw Error("Live sitemap HTTP " + res.status);
  return res.text();
}

async function submitUrls(urls, fetchImpl, mode = "changed-urls") {
  if (!urls.length) return { status: "SKIP", submitted: 0 };
  const body = { host: "toeflhouse.com", key: KEY, keyLocation: ORIGIN + "/" + KEY + ".txt", urlList: urls };
  const keyResponse = await fetchImpl(body.keyLocation, { redirect: "error", signal: AbortSignal.timeout(20000) });
  if (!keyResponse.ok || (await keyResponse.text()).trim() !== KEY) throw Error("Live IndexNow key verification failed");
  const res = await fetchImpl(ENDPOINT, { method: "POST", redirect: "error",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(body), signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw Error("IndexNow HTTP " + res.status);
  return { status: "PASS", submitted: urls.length, httpStatus: res.status, mode };
}

export async function notifyChangedUrls(requested, fetchImpl = fetch) {
  if (!requested.length) return { status: "SKIP", submitted: 0 };
  const xml = await fetchSitemap(fetchImpl);
  const urls = selectChangedUrls(requested, xml);
  return submitUrls(urls, fetchImpl, "changed-urls");
}

export async function notifyFullSitemap(fetchImpl = fetch) {
  const xml = await fetchSitemap(fetchImpl);
  const urls = selectAllSitemapUrls(xml);
  return submitUrls(urls, fetchImpl, "full-sitemap");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    notifyFullSitemap().then(result => console.log(JSON.stringify(result))).catch(error => {
      console.error(error.message);
      process.exitCode = 1;
    });
  } else {
    notifyChangedUrls(args).then(result => console.log(JSON.stringify(result))).catch(error => {
      console.error(error.message);
      process.exitCode = 1;
    });
  }
}
