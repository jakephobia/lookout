/**
 * LOOKOUT — tokens check (CI: `npm run tokens:check`).
 *
 * Verifica che ogni design token referenziato con `var(--token)` nei sorgenti
 * sotto `src/` (file css, ts, tsx) sia definito in `src/styles/design-tokens.css`.
 * Con `--check` (CI) non scrive nulla: esce 1 se trova token non definiti.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const SOURCE_DIR = 'src';
const TOKENS_FILE = 'src/styles/design-tokens.css';
const pattern = /var\((--[a-z0-9-]+)/gi;

function collectFiles(directory) {
  const files = [];
  for (const name of readdirSync(directory)) {
    const fullPath = join(directory, name);
    const stats = statSync(fullPath);
    if (stats.isDirectory()) {
      files.push(...collectFiles(fullPath));
    } else if (/\.(css|ts|tsx)$/.test(name)) {
      files.push(fullPath);
    }
  }
  return files;
}

function collectUsedTokens(files) {
  const used = new Set();
  for (const file of files) {
    const text = readFileSync(file, 'utf8');
    for (const match of text.matchAll(pattern)) {
      used.add(match[1]);
    }
  }
  return used;
}

function collectDefinedTokens() {
  const text = readFileSync(TOKENS_FILE, 'utf8');
  const defined = new Set();
  for (const match of text.matchAll(/(--[a-z0-9-]+)\s*:/gi)) {
    defined.add(match[1]);
  }
  return defined;
}

const used = collectUsedTokens(collectFiles(SOURCE_DIR));
const defined = collectDefinedTokens();
const missing = [...used].filter(token => !defined.has(token)).sort();

if (missing.length > 0) {
  console.error(`tokens:check: ${missing.length} token non definiti:`);
  for (const token of missing) {
    console.error(`  - ${token}`);
  }
  process.exit(1);
}

console.log(
  `tokens:check: OK (${used.size} token usati, tutti definiti in design-tokens.css)`,
);
