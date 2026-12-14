import { execFileSync } from 'node:child_process';

const GIT_ROOT = execFileSync('git', ['rev-parse', '--show-toplevel'], {
  encoding: 'utf8',
  stdio: ['pipe', 'pipe', 'pipe'],
}).trim();

// Pattern di file intoccabili (guardrail Fase 2, PIANO-RIFATTURA-UI § 5).
const UNTOUCHABLE_PATTERNS = [
  // Directory intoccabili. Eccezioni esplicite previste da REFACTOR-MASTER:
  // W6 -> safeOutlookValidator.ts (solo messaggi/helper di presentazione),
  // W14 -> htmlBuilder.ts (solo meta color-scheme), W16 -> cssRules.ts (font stack),
  // Fix post-prove Outlook -> rowGrouping/emailLayoutTreeBuilder/layoutTreeBuilder/vmlFallback/htmlBuilder.
  '^app/src/compiler/(?!safeOutlookValidator\\.ts$|htmlBuilder\\.ts$|cssRules\\.ts$|rowGrouping\\.ts$|emailLayoutTreeBuilder\\.ts$|layoutTreeBuilder\\.ts$|vmlFallback\\.ts$|shapeVml\\.ts$|overlayGroups\\.ts$|types\\.ts$)',
  '^app/src/persistence/',
  // Schemi .maildesigner e snapshot del contratto Zustand
  '^app/src/store/.*schema.*\\.ts$',
  '^app/src/store/__snapshots__/',
  // File di configurazione intoccabili
  '^package\\.json$',
  '^tsconfig.*\\.json$',
  '^vite\\.config\\..*$',
  '^vitest\\.config\\..*$',
  '^playwright\\.config\\..*$',
  // File di schema .maildesigner ovunque nell'albero
  '\\.maildesigner$',
  // Spec E2E congelate (piano Fase 0 / Fase 6)
  '^e2e/(editor-state|drag-drop|modal-focus-trap|smoke\\.cross-browser)\\.spec\\.ts$',
  '^e2e/visual/__baselines__/',
];

function gitList(args) {
  try {
    return execFileSync('git', args, {
      cwd: GIT_ROOT,
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe'],
    }).trim();
  } catch {
    return '';
  }
}

function changedFiles() {
  // In pre-commit si controllano i file staged; altrimenti il working tree.
  let out = gitList(['diff', '--cached', '--name-only']);
  let files = out.split('\n').filter(Boolean);
  if (files.length === 0) {
    out = gitList(['diff', '--name-only']);
    files = out.split('\n').filter(Boolean);
  }
  return files;
}

function matchesAny(file, patterns) {
  return patterns.some(pattern => new RegExp(pattern).test(file));
}

function main() {
  const files = changedFiles();
  const violations = files.filter(file =>
    matchesAny(file, UNTOUCHABLE_PATTERNS),
  );

  if (violations.length > 0) {
    console.error('guard-untouchable: VIOLAZIONE - file intoccabili toccati:');
    for (const violation of violations) {
      console.error(`  - ${violation}`);
    }
    process.exit(1);
  }

  console.log(
    `guard-untouchable: OK (${files.length} file toccati, nessuno intoccabile)`,
  );
  process.exit(0);
}

main();
