/**
 * LOOKOUT — verify-deploy (Fase 6, residuo `npm run build`).
 *
 * Verifica che la build di produzione sia pubblicabile: dist/index.html deve
 * esistere, referenziare almeno un asset JS/CSS in dist/assets e ogni asset
 * referenziato deve essere presente e non vuoto. Exit 1 con messaggio chiaro
 * al primo problema.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

const distDir = resolve('dist');
const indexPath = resolve(distDir, 'index.html');

if (!existsSync(indexPath)) {
  console.error('verify-deploy: dist/index.html assente (build non eseguita).');
  process.exit(1);
}

const html = readFileSync(indexPath, 'utf8');
const assetRefs = [
  ...html.matchAll(/(?:src|href)="\.?\/?(_?assets)\/([^"]+)"/g),
].map(match => ({ dir: match[1], file: match[2] }));

if (assetRefs.length === 0) {
  console.error('verify-deploy: index.html non referenzia asset in /assets/.');
  process.exit(1);
}

for (const ref of assetRefs) {
  const filePath = resolve(distDir, ref.dir, ref.file);
  if (!existsSync(filePath)) {
    console.error(
      `verify-deploy: asset referenziato assente: ${ref.dir}/${ref.file}`,
    );
    process.exit(1);
  }
  if (statSync(filePath).size === 0) {
    console.error(`verify-deploy: asset vuoto: ${ref.dir}/${ref.file}`);
    process.exit(1);
  }
}

const hasScript = assetRefs.some(ref => ref.file.endsWith('.js'));
if (!hasScript) {
  console.error('verify-deploy: nessun bundle JS referenziato in index.html.');
  process.exit(1);
}

console.log(`verify-deploy: OK (${assetRefs.length} asset verificati).`);
