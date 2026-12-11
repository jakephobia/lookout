import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

/**
 * Fase 4 — passo 4.4: audit accessibilità con axe-core.
 * Fallisce se compaiono violazioni di impatto `serious` o `critical`
 * (WCAG 2.0/2.1 A + AA) sulle superfici principali della shell.
 */
test.describe('Accessibilità (axe-core)', () => {
  // L'analisi axe sulla shell completa può superare i 20s di default,
  // soprattutto con più worker in parallelo.
  test.describe.configure({ timeout: 60_000, retries: 1 });

  test('shell editor: nessuna violazione serious/critical', async ({
    page,
  }) => {
    await page.goto('/');
    await page.waitForSelector('.lookout-shell');

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();

    const blocking = results.violations.filter(
      violation =>
        violation.impact === 'serious' || violation.impact === 'critical',
    );

    const summary = blocking.map(violation => ({
      id: violation.id,
      impact: violation.impact,
      help: violation.help,
      nodes: violation.nodes.map(node => node.target),
    }));

    expect(blocking, JSON.stringify(summary, null, 2)).toEqual([]);
  });
});
