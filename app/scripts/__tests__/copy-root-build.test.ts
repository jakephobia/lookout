import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// eslint-disable-next-line import/extensions
import { checkRootDeployClean } from '../copy-root-build.mjs';

const execFileAsync = (cmd: string, args: string[], cwd: string) =>
  new Promise<{ stdout: string; stderr: string }>((resolve, reject) => {
    execFile(cmd, args, { cwd }, (error, stdout, stderr) => {
      if (error) {
        reject(error);
        return;
      }
      resolve({ stdout, stderr });
    });
  });

async function initGitRepo(dir: string) {
  await execFileAsync('git', ['init'], dir);
  await execFileAsync('git', ['config', 'user.email', 'test@test.test'], dir);
  await execFileAsync('git', ['config', 'user.name', 'Test'], dir);
}

async function commitAll(dir: string, message: string) {
  await execFileAsync('git', ['add', '-A'], dir);
  await execFileAsync('git', ['commit', '-m', message], dir);
}

describe('checkRootDeployClean (preflight git)', () => {
  it('non solleva errori se la root e pulita su index.html e _assets', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'lookout-clean-'));
    try {
      await initGitRepo(dir);
      await writeFile(join(dir, 'index.html'), '<html></html>');
      await mkdir(join(dir, '_assets'), { recursive: true });
      await writeFile(join(dir, '_assets', 'main.js'), 'console.log(1);');
      await commitAll(dir, 'init');

      await expect(checkRootDeployClean(dir)).resolves.toBeUndefined();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('solleva un errore chiaro se index.html e modificato (working tree sporco)', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'lookout-dirty-'));
    try {
      await initGitRepo(dir);
      await writeFile(join(dir, 'index.html'), '<html></html>');
      await mkdir(join(dir, '_assets'), { recursive: true });
      await writeFile(join(dir, '_assets', 'main.js'), 'console.log(1);');
      await commitAll(dir, 'init');

      // Sporca index.html (modifica non attribuita/commessa)
      await writeFile(join(dir, 'index.html'), '<html>modified</html>');

      await expect(checkRootDeployClean(dir)).rejects.toThrow(
        /Refusing to overwrite root deploy output/,
      );
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('solleva un errore chiaro se _assets contiene un file non tracciato', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'lookout-untracked-'));
    try {
      await initGitRepo(dir);
      await writeFile(join(dir, 'index.html'), '<html></html>');
      await mkdir(join(dir, '_assets'), { recursive: true });
      await writeFile(join(dir, '_assets', 'main.js'), 'console.log(1);');
      await commitAll(dir, 'init');

      // Aggiunge un file non tracciato dentro _assets
      await writeFile(join(dir, '_assets', 'stale.css'), 'body {}');

      await expect(checkRootDeployClean(dir)).rejects.toThrow(
        /Refusing to overwrite root deploy output/,
      );
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
