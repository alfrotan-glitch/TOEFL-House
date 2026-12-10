#!/usr/bin/env node
// Operator-only IndexNow notification for explicitly reviewed changed canonical URLs.
// No arguments or an empty list must skip without network activity; never submit a full sitemap.
// Successful submission is not evidence that a URL was indexed.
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

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  notifyChangedUrls(args).then(result => console.log(JSON.stringify(result))).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
