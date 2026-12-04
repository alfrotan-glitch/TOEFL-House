import test from "node:test";
import assert from "node:assert/strict";
import { selectChangedUrls, notifyChangedUrls } from "../indexnow-notify.mjs";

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
  assert.deepEqual(await notifyChangedUrls([guide, guide], fetchMock), {status:"PASS",submitted:1,httpStatus:202});
  assert.equal(requests.length, 3);
  assert.deepEqual(JSON.parse(requests[2].opts.body).urlList, [guide]);
  assert.equal(requests[2].opts.method, "POST");
});
test("wrong verification key stops notification before POST", async () => {
  let calls = 0;
  await assert.rejects(notifyChangedUrls([guide], async () => new Response(++calls === 1 ? xml : "wrong")), /key verification failed/);
  assert.equal(calls, 2);
});

test("full-sitemap mode submits all deduplicated canonical URLs after deployment", async () => {
  const { notifyFullSitemap } = await import("../indexnow-notify.mjs");
  const requests = [];
  const fetchMock = async (url, opts) => {
    requests.push({url, opts});
    if (url.endsWith("/sitemap.xml")) return new Response(xml);
    if (url.endsWith(".txt")) return new Response("031eae0168934a01bd08407a30b4a739");
    return new Response(null, {status:202});
  };
  const result = await notifyFullSitemap(fetchMock);
  assert.deepEqual(result, {status:"PASS",submitted:2,httpStatus:202});
  assert.equal(requests.length, 3);
  const body = JSON.parse(requests[2].opts.body);
  assert.deepEqual(body.urlList, [root, guide]);
  assert.equal(body.host, "toeflhouse.com");
  assert.equal(body.key, "031eae0168934a01bd08407a30b4a739");
  assert.equal(body.keyLocation, "https://toeflhouse.com/031eae0168934a01bd08407a30b4a739.txt");
});

test("full-sitemap mode rejects empty sitemap", async () => {
  const { notifyFullSitemap } = await import("../indexnow-notify.mjs");
  await assert.rejects(notifyFullSitemap(async () => new Response("<urlset></urlset>")), /Empty live sitemap/);
});
