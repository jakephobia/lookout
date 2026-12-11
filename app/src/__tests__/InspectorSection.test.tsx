/* LOOKOUT — InspectorSection + PropertiesPanel empty state (Fase 3, #5).
 *
 * Test mirati: la sezione è un toggle accessibile (aria-expanded /
 * aria-controls) e il corpo è nascosto quando chiusa; senza elemento
 * selezionato il pannello mostra il messaggio richiesto.
 */

import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, describe, expect, it } from 'vitest';
import { InspectorSection } from '../components/InspectorSection';
import { PropertiesPanel } from '../components/PropertiesPanel';

function mount(node: ReactNode) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  let root: ReturnType<typeof createRoot> | null = null;
  act(() => {
    root = createRoot(container);
    root.render(node);
  });
  return {
    container,
    unmount: () => act(() => root!.unmount()),
  };
}

describe('InspectorSection', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('espone un toggle accessibile e nasconde il corpo quando chiuso', () => {
    const { container, unmount } = mount(
      <InspectorSection title="Tipografia" id="test-section">
        <p>Contenuto sezione</p>
      </InspectorSection>,
    );

    const header = container.querySelector('button');
    expect(header).not.toBeNull();
    expect(header!.getAttribute('aria-expanded')).toBe('true');
    expect(header!.textContent).toContain('Tipografia');

    const bodyId = header!.getAttribute('aria-controls');
    expect(bodyId).not.toBeNull();
    const body = document.getElementById(bodyId!);
    expect(body).not.toBeNull();
    expect(body!.hasAttribute('hidden')).toBe(false);
    expect(body!.textContent).toContain('Contenuto sezione');

    act(() => {
      header!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(header!.getAttribute('aria-expanded')).toBe('false');
    expect(body!.hasAttribute('hidden')).toBe(true);

    unmount();
  });
});

describe('PropertiesPanel empty state', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('senza elemento selezionato mostra il messaggio richiesto', () => {
    const { container, unmount } = mount(<PropertiesPanel element={null} />);

    expect(
      container.querySelector('aside[aria-label="Pannello Proprietà"]'),
    ).not.toBeNull();
    expect(container.textContent).toContain(
      'Seleziona un elemento per modificarne le proprietà',
    );

    unmount();
  });
});
