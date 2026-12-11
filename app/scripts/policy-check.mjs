import { readFile, readdir } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');

async function readJson(path) {
  return JSON.parse(await readFile(path, 'utf8'));
}

async function walkFiles(dir, out = []) {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isSymbolicLink()) {
      continue;
    }
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules') {
        continue;
      }
      await walkFiles(full, out);
    } else if (entry.isFile()) {
      out.push(full);
    }
  }
  return out;
}

const FROM_RX = /from\s+['"]([^'"]+)['"]/g;
const IMPORT_CALL = /import\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
const REQUIRE = /require\s*\(\s*['"]([^'"]+)['"]\s*\)/g;

const HEX =
  /#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/g;
const RGBA = /\brgba?\s*\(/gi;
const HSLA = /\bhsla?\s*\(/gi;

function packageName(source) {
  if (source.startsWith('@')) {
    const parts = source.split('/');
    return parts.length >= 2 ? `${parts[0]}/${parts[1]}` : source;
  }
  return source.split('/')[0];
}

function isExternalPackage(source) {
  if (source.startsWith('.')) {
    return false; // import relativo
  }
  if (source.startsWith('@/')) {
    return false; // alias tsconfig paths
  }
  if (source.startsWith('node:')) {
    return false; // builtin Node
  }
  if (source.startsWith('/')) {
    return false; // percorso assoluto
  }
  return true;
}

async function main() {
  const pkg = await readJson(join(APP_DIR, 'package.json'));
  const declared = new Set([
    ...Object.keys(pkg.dependencies ?? {}),
    ...Object.keys(pkg.devDependencies ?? {}),
  ]);

  const violations = [];

  // --- 1. Nessun import di pacchetti non dichiarati in package.json ---
  const sources = await walkFiles(join(APP_DIR, 'src'));
  const scripts = await walkFiles(join(APP_DIR, 'scripts'));
  for (const file of [...sources, ...scripts]) {
    if (!/\.(ts|tsx|mjs|js)$/i.test(file)) {
      continue;
    }
    const text = await readFile(file, 'utf8');
    const rel = file.slice(APP_DIR.length + 1);
    for (const rx of [FROM_RX, IMPORT_CALL, REQUIRE]) {
      rx.lastIndex = 0;
      let match;
      while ((match = rx.exec(text)) !== null) {
        const source = match[1];
        if (!isExternalPackage(source)) {
          continue;
        }
        const name = packageName(source);
        if (!declared.has(name)) {
          violations.push(
            `${rel}: import di pacchetto non dichiarato '${source}' (risolto: '${name}')`,
          );
        }
      }
    }
  }

  // --- 2. Zero colori hardcoded fuori da design-tokens.css ---
  const cssFiles = await walkFiles(join(APP_DIR, 'src'));
  for (const file of cssFiles) {
    if (!/\.css$/i.test(file)) {
      continue;
    }
    const rel = file.slice(APP_DIR.length + 1);
    if (rel.endsWith('design-tokens.css')) {
      continue;
    }
    const text = await readFile(file, 'utf8');
    const lines = text.split('\n');
    const check = (rx, label) => {
      rx.lastIndex = 0;
      for (let i = 0; i < lines.length; i++) {
        rx.lastIndex = 0;
        if (rx.test(lines[i])) {
          violations.push(
            `${rel}:${i + 1}: colore hardcoded ${label} fuori da design-tokens.css`,
          );
        }
      }
    };
    check(HEX, 'esadecimale');
    check(RGBA, 'rgba/rgb');
    check(HSLA, 'hsla/hsl');
  }

  if (violations.length > 0) {
    console.error(`policy-check: VIOLAZIONE (${violations.length}):`);
    for (const violation of violations) {
      console.error(`  - ${violation}`);
    }
    process.exit(1);
  }

  console.log(
    'policy-check: OK (nessun import non dichiarato, nessun colore hardcoded fuori da design-tokens.css)',
  );
  process.exit(0);
}

main();
