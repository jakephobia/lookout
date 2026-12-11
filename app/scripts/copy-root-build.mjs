import { copyFile, mkdir, readFile, readdir, rm, stat } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import {
  basename,
  dirname,
  isAbsolute,
  join,
  relative,
  resolve,
  sep,
} from 'node:path';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);

const appDirectory = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const workspaceDirectory = resolve(appDirectory, '..');
const outputDirectory = resolve(appDirectory, 'dist');
const outputIndexPath = join(outputDirectory, 'index.html');
const outputAssetsDirectory = join(outputDirectory, '_assets');
const deployIndexPath = join(workspaceDirectory, 'index.html');
const deployAssetsDirectory = join(workspaceDirectory, '_assets');

const ROOT_DEPLOY_FILES = ['index.html', '_assets'];

function assertPathInside(parentDirectory, targetPath, label) {
  const relativePath = relative(parentDirectory, targetPath);
  const isOutside =
    relativePath === '' ||
    relativePath === '..' ||
    relativePath.startsWith(`..${sep}`) ||
    isAbsolute(relativePath);

  if (isOutside) {
    throw new Error(`${label} is outside ${parentDirectory}: ${targetPath}`);
  }
}

// Validazione dei path (pure, nessuna I/O sul filesystem).
assertPathInside(workspaceDirectory, appDirectory, 'App directory');
assertPathInside(workspaceDirectory, deployIndexPath, 'Deploy index path');
assertPathInside(
  workspaceDirectory,
  deployAssetsDirectory,
  'Deploy assets path',
);

if (
  dirname(deployAssetsDirectory) !== workspaceDirectory ||
  basename(deployAssetsDirectory) !== '_assets'
) {
  throw new Error(
    `Refusing to remove unexpected path: ${deployAssetsDirectory}`,
  );
}

/**
 * Verifica che il working tree git sia pulito sui file di deploy della root
 * (`index.html` e `_assets/`). Se ci sono modifiche non attribuite (tracked
 * modificate/eliminate oppure untracked), solleva un errore invece di
 * sovrascrivere.
 *
 * @param {string} directory directory del repository git (workspace root)
 * @returns {Promise<void>}
 * @throws {Error} se il working tree e' sporco sui file di deploy
 */
export async function checkRootDeployClean(directory = workspaceDirectory) {
  const { stdout } = await execFileAsync(
    'git',
    ['status', '--porcelain', '--', ...ROOT_DEPLOY_FILES],
    { cwd: directory },
  );

  const dirty = stdout.trim();
  if (dirty.length > 0) {
    throw new Error(
      `Refusing to overwrite root deploy output: working tree has unattributed changes on index.html or _assets:\n${dirty}\nCommit or revert root deploy files before running the build.`,
    );
  }
}

async function validateBuildOutput() {
  const indexPathStats = await stat(outputIndexPath).catch(() => undefined);
  if (!indexPathStats?.isFile()) {
    throw new Error(
      `Missing build output: ${outputIndexPath}. Run "npm run build:dist" first.`,
    );
  }

  const indexHtml = await readFile(outputIndexPath, 'utf8');
  if (indexHtml.trim().length === 0) {
    throw new Error(`Empty build output: ${outputIndexPath}`);
  }

  const assetEntries = await readdir(outputAssetsDirectory, {
    withFileTypes: true,
  });
  const nestedEntry = assetEntries.find(entry => !entry.isFile());
  if (nestedEntry) {
    throw new Error(
      `Unsupported nested entry in ${outputAssetsDirectory}: ${nestedEntry.name}`,
    );
  }

  const expectedAssets = assetEntries.map(entry => entry.name).sort();
  if (expectedAssets.length === 0) {
    throw new Error(`No asset files found in ${outputAssetsDirectory}`);
  }

  if (!expectedAssets.some(name => name.endsWith('.js'))) {
    throw new Error('Build output does not contain a JavaScript entry');
  }

  if (!expectedAssets.some(name => name.endsWith('.css'))) {
    throw new Error('Build output does not contain a CSS entry');
  }

  const assetReferences = [
    ...indexHtml.matchAll(/(?:src|href)="\.\/(_assets\/[^"]+)"/g),
  ]
    .map(match => match[1].replace(/^_assets\//, ''))
    .sort();

  for (const reference of assetReferences) {
    if (!expectedAssets.includes(reference)) {
      throw new Error(`index.html references a missing asset: ${reference}`);
    }
  }

  return { indexHtml, expectedAssets };
}

async function main() {
  // Preflight git: rifiuta la copia se la root ha modifiche non attribuite
  // su index.html/_assets. Preserva il contratto deploy esistente (D9).
  await checkRootDeployClean();

  const { expectedAssets } = await validateBuildOutput();

  await rm(deployAssetsDirectory, { recursive: true, force: true });
  await mkdir(deployAssetsDirectory, { recursive: true });

  for (const assetName of expectedAssets) {
    await copyFile(
      join(outputAssetsDirectory, assetName),
      join(deployAssetsDirectory, assetName),
    );
  }

  await copyFile(outputIndexPath, deployIndexPath);

  console.log(
    `Copied index.html and ${expectedAssets.length} asset(s) from app/dist to the deploy root.`,
  );
}

// Esegue solo quando il modulo è invocato direttamente, non quando importato
// da un test (evita di eseguire la copia in fase di import).
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await main();
}
