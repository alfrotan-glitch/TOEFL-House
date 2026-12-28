// Icons are stored as .b64 text in the repo (snapshot pushes are UTF-8 only).
// Run before `wrangler pages deploy` to materialize the PNG files.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
for (const name of ['icon-192.png', 'icon-512.png']) {
  const b64 = readFileSync(join(root, 'icons', `${name}.b64`), 'utf8');
  const buf = Buffer.from(b64.replace(/\s+/g, ''), 'base64');
  if (buf.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') {
    throw new Error(`${name}.b64 did not decode to a PNG`);
  }
  writeFileSync(join(root, 'icons', name), buf);
  console.log(`wrote icons/${name} (${buf.length} bytes)`);
}
