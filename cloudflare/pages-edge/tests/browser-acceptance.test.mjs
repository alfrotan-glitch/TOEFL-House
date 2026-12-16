import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { resolveBaseUrl, isTrackingHost } = require("../browser-acceptance.cjs");

test("resolveBaseUrl defaults to official production origin when TOEFL_BASE is unset", () => {
  const res = resolveBaseUrl({});
  assert.equal(res.root, "https://toeflhouse.com");
  assert.equal(res.origin, "https://toeflhouse.com");
  assert.equal(res.hostname, "toeflhouse.com");
  assert.equal(res.expectTracking, true);
});

test("resolveBaseUrl supports preview HTTPS and loopback HTTP origins without tracking", () => {
  const preview = resolveBaseUrl({ TOEFL_BASE: "https://abc123.toeflhouse.pages.dev/", TOEFL_EXPECT_PREVIEW: "1" });
  assert.equal(preview.root, "https://abc123.toeflhouse.pages.dev");
  assert.equal(preview.expectTracking, false);

  const local = resolveBaseUrl({ TOEFL_BASE: "http://127.0.0.1:8788///", TOEFL_EXPECT_PREVIEW: "1" });
  assert.equal(local.root, "http://127.0.0.1:8788");
  assert.equal(local.expectTracking, false);
});

test("resolveBaseUrl refuses empty TOEFL_BASE, production when preview is expected, retired host, and unsafe URLs", () => {
  assert.throws(() => resolveBaseUrl({ TOEFL_BASE: "" }), /empty value/i);
  assert.throws(() => resolveBaseUrl({ TOEFL_BASE: "   " }), /empty value/i);
  assert.throws(() => resolveBaseUrl({ TOEFL_BASE: "https://toeflhouse.com", TOEFL_EXPECT_PREVIEW: "1" }), /refuses production host/i);
  assert.throws(() => resolveBaseUrl({ TOEFL_EXPECT_PREVIEW: "1" }), /refuses production host/i);
  assert.throws(() => resolveBaseUrl({ TOEFL_BASE: "https://toeflhouse.pages.dev", TOEFL_EXPECT_PREVIEW: "1" }), /refuses production host/i);
  assert.throws(() => resolveBaseUrl({ TOEFL_BASE: "https://the-toefl-house.pages.dev" }), /retired production host/i);
  assert.throws(() => resolveBaseUrl({ TOEFL_BASE: "https://old.the-toefl-house.pages.dev" }), /retired production host/i);
  assert.throws(() => resolveBaseUrl({ TOEFL_BASE: "http://example.com" }), /Unsupported TOEFL_BASE/i);
  assert.throws(() => resolveBaseUrl({ TOEFL_BASE: "javascript:alert(1)" }), /Unsupported TOEFL_BASE/i);
  assert.throws(() => resolveBaseUrl({ TOEFL_BASE: "not-a-url" }), /Invalid TOEFL_BASE/i);
  assert.throws(() => resolveBaseUrl({ TOEFL_BASE: "https://toeflhouse.com/?x=1" }), /bare origin/i);
});

test("isTrackingHost matches only canonical tracking origins", () => {
  assert.equal(isTrackingHost("toeflhouse.com"), true);
  assert.equal(isTrackingHost("toeflhouse.pages.dev"), true);
  assert.equal(isTrackingHost("preview.toeflhouse.pages.dev"), false);
  assert.equal(isTrackingHost("127.0.0.1"), false);
  assert.equal(isTrackingHost("the-toefl-house.pages.dev"), false);
});
