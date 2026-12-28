import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const scope = 'https://staff.toeflhouse.com/ams/';
const keyFor = (input) => typeof input === 'string' ? new URL(input, scope).href : input.url;
const response = (body) => ({ ok: true, type: 'basic', body, clone() { return response(body); } });

function makeWorker() {
  const listeners = {};
  const entries = new Map();
  const deleted = [];
  let claimed = false;
  const cache = {
    async add(url) { entries.set(keyFor(url), response(`cached:${keyFor(url)}`)); },
    async addAll(urls) {
      for (const url of urls) entries.set(keyFor(url), response(`cached:${keyFor(url)}`));
    },
    async put(request, value) { entries.set(keyFor(request), value); }
  };
  const caches = {
    async open() { return cache; },
    async match(request) { return entries.get(keyFor(request)) || null; },
    async keys() { return ['toefl-ams-static-v4', 'toefl-ams-static-v5', 'toefl-ams-static-v6']; },
    async delete(name) { deleted.push(name); return true; }
  };
  const self = {
    location: new URL(`${scope}sw.js`),
    clients: { async claim() { claimed = true; } },
    async skipWaiting() {},
    addEventListener(type, handler) { listeners[type] = handler; }
  };
  const context = {
    self, caches, URL, console,
    async fetch(request) { return response(`network:${keyFor(request)}`); }
  };
  vm.runInNewContext(source, context, { filename: 'sw.js' });

  async function install() {
    let pending;
    listeners.install({ waitUntil(promise) { pending = promise; } });
    await pending;
  }
  async function activate() {
    let pending;
    listeners.activate({ waitUntil(promise) { pending = promise; } });
    await pending;
  }
  async function fetchEvent(request) {
    let pending, called = false;
    listeners.fetch({ request, respondWith(promise) { called = true; pending = Promise.resolve(promise); } });
    return { called, response: pending ? await pending : null };
  }
  return { context, entries, deleted, install, activate, fetchEvent, get claimed() { return claimed; } };
}

test('service worker caches only static assets and provides an offline shell', async () => {
  const worker = makeWorker();
  await worker.install();
  assert.equal(worker.entries.size, 8);
  assert.ok([...worker.entries.keys()].every((url) => url.startsWith(scope)));

  // Online navigation is network-only and is not inserted into the cache.
  const onlineNavigation = await worker.fetchEvent({ method: 'GET', mode: 'navigate', url: `${scope}reports` });
  assert.equal(onlineNavigation.called, true);
  assert.equal(onlineNavigation.response.body, `network:${scope}reports`);
  assert.equal(worker.entries.has(`${scope}reports`), false);

  worker.context.fetch = async () => { throw new Error('offline'); };
  const offlineNavigation = await worker.fetchEvent({ method: 'GET', mode: 'navigate', url: `${scope}reports` });
  assert.equal(offlineNavigation.response.body, `cached:${scope}index.html`);
  const offlineAsset = await worker.fetchEvent({ method: 'GET', mode: 'same-origin', url: `${scope}styles.css` });
  assert.equal(offlineAsset.response.body, `cached:${scope}styles.css`);

  for (const request of [
    { method: 'GET', mode: 'same-origin', url: 'https://staff.toeflhouse.com/api/me' },
    { method: 'GET', mode: 'same-origin', url: `${scope}api/me` },
    { method: 'POST', mode: 'same-origin', url: `${scope}styles.css` },
    { method: 'GET', mode: 'same-origin', url: 'https://example.com/styles.css' }
  ]) assert.equal((await worker.fetchEvent(request)).called, false);
});

test('service worker activation removes the previous cache and claims clients', async () => {
  const worker = makeWorker();
  await worker.activate();
  assert.deepEqual(worker.deleted, ['toefl-ams-static-v4', 'toefl-ams-static-v5', 'toefl-ams-static-v6']);
  assert.equal(worker.claimed, true);
});
