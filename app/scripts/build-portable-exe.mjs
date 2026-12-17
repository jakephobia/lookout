import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const appDirectory = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const workspaceDirectory = resolve(appDirectory, '..');
const buildDirectory = join(appDirectory, 'dist');
const outputDirectory = join(workspaceDirectory, 'dist');
const outputExe = join(outputDirectory, 'LOOKOUT.exe');
const sourceFile = join(appDirectory, 'packaging', 'LookoutPortable.cs');
const iconFile = join(appDirectory, 'packaging', 'lookout.ico');

function findCompiler() {
  const windowsDirectory = process.env.WINDIR || 'C:\\Windows';
  const candidates = [
    join(
      windowsDirectory,
      'Microsoft.NET',
      'Framework64',
      'v4.0.30319',
      'csc.exe',
    ),
    join(
      windowsDirectory,
      'Microsoft.NET',
      'Framework',
      'v4.0.30319',
      'csc.exe',
    ),
  ];
  const found = candidates.find(candidate => existsSync(candidate));
  if (!found) {
    throw new Error(
      'csc.exe (.NET Framework 4.x) non trovato: impossibile compilare LOOKOUT.exe.',
    );
  }
  return found;
}

function collectFiles(directory) {
  const result = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) {
      continue;
    }
    const fullPath = join(directory, entry.name);
    if (entry.isDirectory()) {
      result.push(...collectFiles(fullPath));
    } else if (entry.isFile()) {
      if (statSync(fullPath).size > 0 || entry.name === 'index.html') {
        result.push(fullPath);
      }
    }
  }
  return result;
}

function resourceNameFor(relativePath) {
  const normalized = relativePath.split(sep).join('/');
  return `LOOKOUT.res.${normalized.replace(/[^A-Za-z0-9]/g, '_')}`;
}

function main() {
  const required = [
    join(buildDirectory, 'index.html'),
    join(buildDirectory, '_assets', 'main.js'),
    join(buildDirectory, '_assets', 'main.css'),
    sourceFile,
  ];
  const missing = required.filter(file => !existsSync(file));
  if (missing.length > 0) {
    throw new Error(
      `Build web incompleta: manca ${missing.join(', ')}. Esegui prima "npm run build:dist".`,
    );
  }

  const webFiles = collectFiles(buildDirectory);
  const resourceArgs = [];
  const seenNames = new Set();
  for (const file of webFiles) {
    const relativePath = relative(buildDirectory, file);
    const alias = resourceNameFor(relativePath);
    if (seenNames.has(alias)) {
      throw new Error(`Risorsa duplicata per alias ${alias}: ${relativePath}`);
    }
    seenNames.add(alias);
    resourceArgs.push(`/resource:${file},${alias}`);
  }

  const compiler = findCompiler();
  const args = [
    '/nologo',
    '/target:winexe',
    '/optimize+',
    '/platform:anycpu',
    '/codepage:65001',
    `/out:${outputExe}`,
    '/reference:System.dll',
    '/reference:System.Drawing.dll',
    '/reference:System.Windows.Forms.dll',
    ...(existsSync(iconFile) ? [`/win32icon:${iconFile}`] : []),
    ...resourceArgs,
    sourceFile,
  ];

  execFileSync(compiler, args, { cwd: workspaceDirectory, stdio: 'inherit' });

  if (!existsSync(outputExe)) {
    throw new Error(`Compilazione non riuscita: ${outputExe} non creato.`);
  }
  const size = statSync(outputExe).size;
  console.log(
    `LOOKOUT.exe portabile creato (${(size / 1024).toFixed(1)} KB, ${webFiles.length} risorse incorporate).`,
  );
  if (!existsSync(join(outputDirectory, 'index.html'))) {
    console.warn(
      'Nota: dist/index.html non presente; LOOKOUT.exe e comunque autonomo.',
    );
  }
}

main();
