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


test("CLI with no changed URLs skips without submission", async () => {
  const { execFileSync } = await import("node:child_process");
  const { fileURLToPath } = await import("node:url");
  const output = execFileSync(process.execPath, [fileURLToPath(new URL("../indexnow-notify.mjs", import.meta.url))], {encoding:"utf8"});
  assert.deepEqual(JSON.parse(output), {status:"SKIP",submitted:0});
});
