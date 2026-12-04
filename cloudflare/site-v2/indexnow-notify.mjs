#!/usr/bin/env node
// Operator-only notification after verified production release. Supports two modes:
// 1. Explicit changed-URL list: submit only reviewed changed canonical URLs.
// 2. Full-sitemap: submit all canonical sitemap URLs after a verified deployment
//    (IndexNow deduplicates unchanged URLs server-side).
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
        u.href !== value || !sitemap.has(value)) throw Error("URL is not an exact live canonical sitemap entry");
    selected.add(value);
  }
  return [...selected];
}

function extractSitemapUrls(xml) {
  const all = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
  if (!all.length) throw Error("Empty live sitemap");
  return [...new Set(all)];
}

async function fetchSitemap(fetchImpl) {
  const res = await fetchImpl(ORIGIN + "/sitemap.xml", { redirect: "error", signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw Error("Live sitemap HTTP " + res.status);
  return res.text();
}

async function submitUrls(urls, fetchImpl) {
  if (!urls.length) return { status: "SKIP", submitted: 0 };
  const body = { host: "toeflhouse.com", key: KEY, keyLocation: ORIGIN + "/" + KEY + ".txt", urlList: urls };
  const keyResponse = await fetchImpl(body.keyLocation, { redirect: "error", signal: AbortSignal.timeout(20000) });
  if (!keyResponse.ok || (await keyResponse.text()).trim() !== KEY) throw Error("Live IndexNow key verification failed");
  const res = await fetchImpl(ENDPOINT, { method: "POST", redirect: "error",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(body), signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw Error("IndexNow HTTP " + res.status);
  return { status: "PASS", submitted: urls.length, httpStatus: res.status };
}

export async function notifyChangedUrls(requested, fetchImpl = fetch) {
  if (!requested.length) return { status: "SKIP", submitted: 0 };
  const xml = await fetchSitemap(fetchImpl);
  const urls = selectChangedUrls(requested, xml);
  return submitUrls(urls, fetchImpl);
}

export async function notifyFullSitemap(fetchImpl = fetch) {
  const xml = await fetchSitemap(fetchImpl);
  const urls = extractSitemapUrls(xml);
  return submitUrls(urls, fetchImpl);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  // No args: full-sitemap mode (post-deployment submission).
  // With args: submit only the explicitly listed changed URLs.
  const fn = args.length ? notifyChangedUrls(args) : notifyFullSitemap();
  fn.then(result => console.log(JSON.stringify(result))).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
