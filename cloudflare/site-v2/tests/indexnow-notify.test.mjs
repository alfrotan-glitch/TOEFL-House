import test from "node:test";
import assert from "node:assert/strict";
import { selectChangedUrls, selectAllSitemapUrls, notifyChangedUrls, notifyFullSitemap } from "../indexnow-notify.mjs";

const root = "https://toeflhouse.com/";
const guide = root + "fa/guides/english-for-beginners/";
const xml = "<urlset><url><loc>" + root + "</loc></url><url><loc>" + guide + "</loc></url></urlset>";
test("only explicitly changed sitemap entries are selected and deduplicated", () => {
  assert.deepEqual(selectChangedUrls([guide, guide], xml), [guide]);
  assert.throws(() => selectChangedUrls([], xml));
  for (const bad of [root + "?utm_source=test", root + "#a", root + "admin/", "https://toeflhouse.pages.dev/", "https://other.example/"]) {
    assert.throws(() => selectChangedUrls([bad], xml));
  }
});
test("empty notification does not access any network", async () => {
  assert.deepEqual(await notifyChangedUrls([], () => { throw Error("unexpected fetch"); }), {status:"SKIP",submitted:0});
});
test("verified key and sitemap permit one exact mock submission", async () => {
  const requests = [];
  const fetchMock = async (url, opts) => {
    requests.push({url, opts});
    if (url.endsWith("/sitemap.xml")) return new Response(xml);
    if (url.endsWith(".txt")) return new Response("031eae0168934a01bd08407a30b4a739");
    return new Response(null, {status:202});
  };
  assert.deepEqual(await notifyChangedUrls([guide, guide], fetchMock), {status:"PASS",submitted:1,httpStatus:202,mode:"changed-urls"});
  assert.equal(requests.length, 3);
  assert.deepEqual(JSON.parse(requests[2].opts.body).urlList, [guide]);
  assert.equal(requests[2].opts.method, "POST");
});
test("wrong verification key stops notification before POST", async () => {
  let calls = 0;
  await assert.rejects(notifyChangedUrls([guide], async () => new Response(++calls === 1 ? xml : "wrong")), /key verification failed/);
  assert.equal(calls, 2);
});


test("CLI with no args runs full-sitemap mode and fails gracefully without network", async () => {
  const { execFileSync } = await import("node:child_process");
  const { fileURLToPath } = await import("node:url");
  try {
    // In a sandbox without network access, full-sitemap mode cannot fetch the live sitemap.
    // The CLI must exit non-zero with a clear error rather than claiming success.
    execFileSync(process.execPath, [fileURLToPath(new URL("../indexnow-notify.mjs", import.meta.url))], {encoding:"utf8"});
    assert.fail("Expected CLI to fail when live sitemap is unreachable");
  } catch (err) {
    // execFileSync throws on non-zero exit — verify the error mentions the sitemap fetch failure.
    const stderr = (err.stderr || "").toString();
    assert.match(stderr, /Live sitemap HTTP|fetch failed|ENOTFOUND|ECONNREFUSED|unreachable|error/i);
  }
});
test("CLI with explicit changed URLs validates against sitemap before submission", async () => {
  const { execFileSync } = await import("node:child_process");
  const { fileURLToPath } = await import("node:url");
  // Passing an invalid URL (not on the live sitemap) must fail before any POST.
  try {
    execFileSync(process.execPath, [
      fileURLToPath(new URL("../indexnow-notify.mjs", import.meta.url)),
      "https://toeflhouse.com/nonexistent-page/"
    ], {encoding:"utf8"});
    assert.fail("Expected CLI to reject a URL not on the live sitemap");
  } catch (err) {
    const stderr = (err.stderr || "").toString();
    assert.match(stderr, /not an exact live canonical sitemap entry|Live sitemap HTTP|fetch failed/i);
  }
});
test("full-sitemap mode submits all canonical URLs after verified release", async () => {
  const requests = [];
  const fetchMock = async (url, opts) => {
    requests.push({url, opts});
    if (url.endsWith("/sitemap.xml")) return new Response(xml);
    if (url.endsWith(".txt")) return new Response("031eae0168934a01bd08407a30b4a739");
    return new Response(null, {status:202});
  };
  const result = await notifyFullSitemap(fetchMock);
  assert.equal(result.status, "PASS");
  assert.equal(result.submitted, 2);
  assert.equal(result.mode, "full-sitemap");
  assert.equal(requests.length, 3);
  assert.deepEqual(JSON.parse(requests[2].opts.body).urlList, [root, guide]);
});
test("full-sitemap mode deduplicates and validates against live sitemap", () => {
  const urls = selectAllSitemapUrls(xml);
  assert.deepEqual(urls, [root, guide]);
  assert.throws(() => selectAllSitemapUrls("<urlset></urlset>"), /Empty live sitemap/);
});
test("distinguishes submission acceptance from indexing claim", async () => {
  // A 202 from IndexNow means the notification was received, NOT that pages are indexed.
  const fetchMock = async (url) => {
    if (url.endsWith("/sitemap.xml")) return new Response(xml);
    if (url.endsWith(".txt")) return new Response("031eae0168934a01bd08407a30b4a739");
    return new Response(null, {status:202});
  };
  const result = await notifyFullSitemap(fetchMock);
  // The result records submission status only — no "indexed" claim.
  assert.equal(result.status, "PASS");
  assert.ok(!("indexed" in result));
  assert.ok(!("ranking" in result));
});
