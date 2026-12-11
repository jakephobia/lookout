/**
 * LOOKOUT — size gate (CI: `npm run size:check`).
 *
 * Somma la dimensione gzip degli asset in `dist/_assets` e fallisce oltre 5 MB.
 */
import { gzipSync } from 'node:zlib';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ASSETS_DIR = 'dist/_assets';
const LIMIT_BYTES = 5 * 1024 * 1024;

let entries;
try {
  entries = readdirSync(ASSETS_DIR).filter(name =>
    statSync(join(ASSETS_DIR, name)).isFile(),
  );
} catch {
  console.error(
    `size:check: directory ${ASSETS_DIR} assente (build non eseguita).`,
  );
  process.exit(1);
}

if (entries.length === 0) {
  console.error(`size:check: nessun asset in ${ASSETS_DIR}.`);
  process.exit(1);
}

let total = 0;
for (const name of entries) {
  const raw = readFileSync(join(ASSETS_DIR, name));
  const gzip = gzipSync(raw).length;
  total += gzip;
  console.log(`${name}: ${gzip} B gzip`);
}

const mb = (total / (1024 * 1024)).toFixed(2);
if (total > LIMIT_BYTES) {
  console.error(`size:check: FAIL ${mb} MB gzip > 5 MB`);
  process.exit(1);
}
console.log(`size:check: OK (${mb} MB gzip <= 5 MB)`);
