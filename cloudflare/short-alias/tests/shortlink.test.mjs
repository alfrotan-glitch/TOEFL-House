import assert from "node:assert/strict";
import test from "node:test";

const alias = "https://toeflhouse.pages.dev";
const canonical = "https://toeflhouse.com";
const paths = [
  "/",
  "/fa/",
  "/ps/",
  "/fa/admissions/?program=special-speaking&utm_source=facebook",
  "/sitemap.xml",
];

for (const path of paths) {
  test(`Pages alias permanently redirects ${path} to the official domain`, async () => {
    const response = await fetch(alias + path, {
      redirect: "manual",
      signal: AbortSignal.timeout(25000),
    });
    assert.equal(response.status, 301);
    assert.equal(response.headers.get("location"), canonical + path);
  });
}

test("Pages alias advertises the official sitemap and excludes private paths", async () => {
  const response = await fetch(alias + "/robots.txt", {
    redirect: "manual",
    signal: AbortSignal.timeout(25000),
  });
  assert.equal(response.status, 200);
  const robots = await response.text();
  assert.match(robots, /^Sitemap: https:\/\/toeflhouse\.com\/sitemap\.xml$/m);
  for (const path of ["/admin/", "/cms/", "/api/"]) {
    assert.ok(robots.split(/\r?\n/).includes(`Disallow: ${path}`), path);
  }
});
