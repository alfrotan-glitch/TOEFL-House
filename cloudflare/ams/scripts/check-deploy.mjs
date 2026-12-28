// Preflight: refuse to deploy while wrangler.toml still carries placeholders.
// Deploying with REPLACE_WITH_* values can overwrite the live D1 binding,
// ACCESS_AUD or BOOTSTRAP_ADMIN_EMAIL in Pages settings and lock everyone
// out (the API fails closed without a valid Access JWT).
import { readFileSync } from 'node:fs';
const toml = readFileSync(new URL('../wrangler.toml', import.meta.url), 'utf8');
const bad = [...toml.matchAll(/REPLACE_WITH_[A-Z0-9_]+/g)].map(m => m[0]);
if (bad.length) {
  console.error('Deploy blocked: wrangler.toml still contains placeholders: ' + [...new Set(bad)].join(', '));
  console.error('Fill the real D1 database_id, BOOTSTRAP_ADMIN_EMAIL and ACCESS_AUD locally (do not commit secrets), then deploy again.');
  process.exit(1);
}
console.log('Deploy preflight OK: no placeholders in wrangler.toml');
