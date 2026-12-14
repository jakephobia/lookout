/* LOOKOUT — ExportPreviewModal: toggle simulazione Outlook Desktop (W18).
 *
 * Test mirato del comportamento UI: la scheda "Outlook Desktop" mostra
 * l'HTML simulato con disclaimer e avvisi, mentre Desktop 600 / Mobile 375
 * continuano a usare l'HTML compilato originale.
 */

import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ExportPreviewModal } from '../components/ExportPreviewModal';

const noop = vi.fn();
const noopAsync = vi.fn(() => Promise.resolve());

const SAMPLE_HTML =
  '<html><head></head><body>' +
  '<div style="border-radius: 12px; display: flex;">Ciao</div>' +
  '</body></html>';

function renderModal() {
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
