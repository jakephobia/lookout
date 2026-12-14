/* LOOKOUT — ExportPreviewModal: toggle simulazione Outlook Desktop (W18).
 *
 * Test mirato del comportamento UI: la scheda "Outlook Desktop" mostra
 * l'HTML simulato con disclaimer e avvisi, mentre Desktop 600 / Mobile 375
 * continuano a usare l'HTML compilato originale.
 */

import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ExportPreviewModal,
  type ExportPreviewModalProps,
} from '../components/ExportPreviewModal';
import type { GmailBudgetReport } from '../utils/preflight';

const noop = vi.fn();
const noopAsync = vi.fn(() => Promise.resolve());

const SAMPLE_HTML =
  '<html><head></head><body>' +
  '<div style="border-radius: 12px; display: flex;">Ciao</div>' +
  '</body></html>';

const SAMPLE_BUDGET: GmailBudgetReport = {
  budgetBytes: 102 * 1024,
  htmlBytes: 120000,
  imageBytes: 2048,
  htmlOverBudget: true,
  imagesOverBudget: false,
  overBudget: true,
  unmeasuredImageCount: 0,
  suggestions: ['Riduci il numero di elementi o accorcia i testi.'],
};

function renderModal(overrides: Partial<ExportPreviewModalProps> = {}) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(
      <ExportPreviewModal
        open
        onClose={noop}
        html={SAMPLE_HTML}
        status="PARTIAL"
        issues={[
          {
            elementId: 'el-1',
            type: 'WARNING',
            code: 'BORDER_RADIUS_NOT_SUPPORTED',
            message: 'Proprietà CSS border-radius richiede VML fallback.',
            fixHint: 'Usa angoli squadrati.',
          },
        ]}
        busy={false}
        isStale={false}
        errorMessage={null}
        onReexport={noop}
        onDownload={noop}
        onCopy={noopAsync}
        {...overrides}
      />,
    );
  });
  return {
    container,
    unmount: () => {
      act(() => root.unmount());
      container.remove();
    },
  };
}

function clickButtonByText(container: HTMLElement, text: string): void {
  const button = Array.from(container.querySelectorAll('button')).find(
    candidate => candidate.textContent?.includes(text),
  );
  expect(button, text).toBeDefined();
  act(() => {
    button?.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true }),
    );
  });
}

function sheet(container: HTMLElement): HTMLElement {
  const element = container.querySelector<HTMLElement>(
    '[data-testid="export-preview-sheet"]',
  );
  expect(element).not.toBeNull();
  return element as HTMLElement;
}

function frameHtml(container: HTMLElement): string {
  const frame = container.querySelector<HTMLIFrameElement>('iframe');
  expect(frame).not.toBeNull();
  return frame?.getAttribute('srcdoc') ?? '';
}

const unmounts: Array<() => void> = [];

afterEach(() => {
  while (unmounts.length > 0) {
    unmounts.pop()?.();
  }
});

describe('ExportPreviewModal — Outlook Desktop simulato', () => {
  it('attiva la simulazione con disclaimer, avvisi e HTML trasformato', () => {
    const { container, unmount } = renderModal();
    unmounts.push(unmount);

    expect(sheet(container).getAttribute('data-device')).toBe('desktop');
    expect(frameHtml(container)).toBe(SAMPLE_HTML);
    expect(
      container.querySelector('[data-testid="outlook-simulation-disclaimer"]'),
    ).toBeNull();

    clickButtonByText(container, 'Outlook Desktop');

    expect(sheet(container).getAttribute('data-device')).toBe(
      'outlook-desktop',
    );
    const disclaimer = container.querySelector(
      '[data-testid="outlook-simulation-disclaimer"]',
    );
    expect(disclaimer?.textContent).toMatch(/Simulazione approssimata/);
    expect(
      container.querySelector('[data-effect="border-radius"]'),
    ).not.toBeNull();
    expect(frameHtml(container)).not.toContain('border-radius: 12px');
    expect(frameHtml(container)).toContain('data-outlook-simulation');
    expect(frameHtml(container)).toContain('display: block');
  });

  it('mantiene Desktop 600 e Mobile 375 sull’HTML originale', () => {
    const { container, unmount } = renderModal();
    unmounts.push(unmount);

    clickButtonByText(container, 'Outlook Desktop');
    expect(frameHtml(container)).not.toBe(SAMPLE_HTML);

    clickButtonByText(container, 'Mobile 375');
    expect(sheet(container).getAttribute('data-device')).toBe('mobile');
    expect(frameHtml(container)).toBe(SAMPLE_HTML);
    expect(
      container.querySelector('[data-testid="outlook-simulation-disclaimer"]'),
    ).toBeNull();

    clickButtonByText(container, 'Desktop 600');
    expect(sheet(container).getAttribute('data-device')).toBe('desktop');
    expect(frameHtml(container)).toBe(SAMPLE_HTML);
  });
});

describe('ExportPreviewModal — azioni download HTML', () => {
  it('distingue HTML senza immagini da HTML con immagini incluse', () => {
    const onDownload = vi.fn();
    const onDownloadPackFile = vi.fn();
    const { container, unmount } = renderModal({
      onDownload,
      onDownloadPackFile,
    });
    unmounts.push(unmount);

    const rawButton = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Scarica HTML senza immagini"]',
    );
    expect(rawButton).not.toBeNull();
    expect(rawButton?.textContent).toContain('Scarica HTML senza immagini');
    expect(rawButton?.title).toBe(
      'Scarica l’HTML senza incorporare le immagini',
    );
    expect(
      container.querySelector('button[aria-label="Salva HTML"]'),
    ).toBeNull();

    const packButton = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Scarica HTML con immagini incluse"]',
    );
    expect(packButton).not.toBeNull();
    expect(packButton?.textContent).toContain('HTML con immagini incluse');
    expect(packButton?.title).toBe(
      'Scarica l’HTML con le immagini incorporate nel file',
    );

    act(() => {
      rawButton?.dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true }),
      );
    });
    expect(onDownload).toHaveBeenCalledTimes(1);

    act(() => {
      packButton?.dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true }),
      );
    });
    expect(onDownloadPackFile).toHaveBeenCalledWith('html');
  });
});

describe('ExportPreviewModal — Budget Gmail', () => {
  it('mostra Budget Gmail informativo con contatore HTML/immagini e suggerimenti', () => {
    const { container, unmount } = renderModal({
      gmailBudget: SAMPLE_BUDGET,
      showGmailBudget: true,
    });
    unmounts.push(unmount);

    const section = container.querySelector(
      '[data-testid="export-gmail-budget"]',
    );
    expect(section).not.toBeNull();
    expect(section?.textContent).toContain('Budget Gmail');
    expect(section?.textContent).toContain('Limite circa 102 KB');
    expect(section?.textContent).toContain('solo un avviso');
    expect(
      container.querySelector('[data-testid="gmail-budget-html"]')?.textContent,
    ).toContain('117 KB');
    expect(
      container.querySelector('[data-testid="gmail-budget-html"]')?.textContent,
    ).toContain('Oltre 102 KB');
    expect(
      container.querySelector('[data-testid="gmail-budget-images"]')
        ?.textContent,
    ).toContain('2 KB');
    expect(section?.textContent).toContain('Suggerimenti');
    expect(section?.textContent).toContain(
      'Riduci il numero di elementi o accorcia i testi.',
    );
  });

  it('resta visibile con export bloccato e non duplica il budget del pannello toolbar', () => {
    const blocked = renderModal({
      status: 'UNSAFE',
      safeOutlook: true,
      issues: [
        {
          elementId: 'el-1',
          type: 'ERROR',
          code: 'VML_REQUIRED',
          message: 'Serve fallback VML.',
        },
      ],
      gmailBudget: SAMPLE_BUDGET,
      showGmailBudget: true,
    });
    unmounts.push(blocked.unmount);

    expect(
      blocked.container.querySelector('[data-testid="export-blocked-callout"]'),
    ).not.toBeNull();
    expect(
      blocked.container.querySelector('[data-testid="export-gmail-budget"]'),
    ).not.toBeNull();
    expect(
      blocked.container.querySelector('[data-testid="gmail-budget-html"]'),
    ).not.toBeNull();

    const hidden = renderModal({
      gmailBudget: SAMPLE_BUDGET,
      showGmailBudget: false,
    });
    unmounts.push(hidden.unmount);
    expect(
      hidden.container.querySelector('[data-testid="export-gmail-budget"]'),
    ).toBeNull();
  });
});
