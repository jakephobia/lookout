import { act } from 'react';
import ReactDOM from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Onboarding, type OnboardingProps } from '../components/Onboarding';
import {
  ensureDraftOnboardingKey,
  isOnboardingComplete,
  loadOnboardingState,
  onboardingStorageKey,
  renewDraftOnboardingKey,
  saveOnboardingState,
  shouldShowOnboarding,
  withSkipped,
  withStepCompleted,
} from '../storage/onboardingState';

const PANEL_SELECTOR = '[data-testid="lookout-onboarding"]';
const PROJECT_KEY = 'project:test';

function panel(): HTMLElement | null {
  return document.querySelector(PANEL_SELECTOR);
}

function findButton(text: string): HTMLButtonElement | null {
  const scope = panel();
  if (!scope) {
    return null;
  }
  return (
    (Array.from(scope.querySelectorAll('button')).find(button =>
      button.textContent?.includes(text),
    ) as HTMLButtonElement | undefined) ?? null
  );
}

function clickButton(text: string): void {
  const button = findButton(text);
  if (!button) {
    throw new Error(`Pulsante "${text}" non trovato`);
  }
  act(() => {
    button.click();
  });
}

function pressEscape(): void {
  act(() => {
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
  });
}

describe('Onboarding (W11)', () => {
  let container: HTMLDivElement = document.createElement('div');
  let root: ReturnType<typeof ReactDOM.createRoot> =
    ReactDOM.createRoot(container);

  function makeProps(
    overrides: Partial<OnboardingProps> = {},
  ): OnboardingProps {
    return {
      projectKey: PROJECT_KEY,
      onApplyWidth: vi.fn(),
      onApplyPalette: vi.fn(),
      onAddFirstBlock: vi.fn(),
      ...overrides,
    };
  }

  function mount(overrides: Partial<OnboardingProps> = {}): OnboardingProps {
    const props = makeProps(overrides);
    act(() => {
      root.render(<Onboarding {...props} />);
    });
    return props;
  }

  function remount(props: OnboardingProps): void {
    act(() => {
      root.unmount();
    });
    root = ReactDOM.createRoot(container);
    act(() => {
      root.render(<Onboarding {...props} />);
    });
  }

  beforeEach(() => {
    window.localStorage.clear();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = ReactDOM.createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    document.body.removeChild(container);
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it('mostra i 3 passi al primo avvio con semantica di dialog non modale', () => {
    mount();

    const dialog = panel();
    expect(dialog).not.toBeNull();
    expect(dialog!.getAttribute('role')).toBe('dialog');
    expect(dialog!.getAttribute('aria-modal')).toBe('false');
    expect(dialog!.getAttribute('aria-labelledby')).toBe(
      'lookout-onboarding-title',
    );
    expect(document.getElementById('lookout-onboarding-title')).not.toBeNull();
    expect(dialog!.textContent).toContain('Larghezza pagina');
    expect(dialog!.textContent).toContain('Palette colori');
    expect(dialog!.textContent).toContain('Primo blocco');
    expect(dialog!.textContent).toContain('Passo 1 di 3');
  });

  it('non attira il focus all apertura e non usa un backdrop modale', () => {
    mount();

    expect(document.activeElement).toBe(document.body);
    expect(document.querySelector('.lookout-dialog-backdrop')).toBeNull();
  });

  it('Salta persiste lo stato e non riappare dopo un remount', () => {
    const props = mount();
    const skip = findButton('Salta');
    expect(skip).not.toBeNull();

    clickButton('Salta');

    expect(panel()).toBeNull();
    const stored = loadOnboardingState(PROJECT_KEY);
    expect(stored.skipped).toBe(true);
    expect(shouldShowOnboarding(stored)).toBe(false);

    remount(props);
    expect(panel()).toBeNull();
  });

  it('lo stato è isolato per progetto: saltare uno non salta gli altri', () => {
    mount({ projectKey: 'project:alpha' });
    clickButton('Salta');
    expect(panel()).toBeNull();

    act(() => {
      root.unmount();
    });
    root = ReactDOM.createRoot(container);
    const propsBeta = makeProps({ projectKey: 'project:beta' });
    act(() => {
      root.render(<Onboarding {...propsBeta} />);
    });

    expect(panel()).not.toBeNull();
    expect(loadOnboardingState('project:alpha').skipped).toBe(true);
    expect(loadOnboardingState('project:beta').skipped).toBe(false);
  });

  it('la scelta della larghezza applica il valore e avanza al passo 2', () => {
    const props = mount();

    clickButton('Compatta');

    expect(props.onApplyWidth).toHaveBeenCalledWith(600);
    expect(loadOnboardingState(PROJECT_KEY).completedSteps).toContain('width');
    expect(panel()!.textContent).toContain('Passo 2 di 3');
    expect(panel()!.textContent).toContain('Scegli i colori di partenza');
  });

  it('la palette applica il token di sfondo e avanza al passo 3', () => {
    const props = mount();

    clickButton('Compatta');
    clickButton('Chiaro');

    expect(props.onApplyPalette).toHaveBeenCalledWith('--color-neutral-0');
    expect(loadOnboardingState(PROJECT_KEY).completedSteps).toContain(
      'palette',
    );
    expect(panel()!.textContent).toContain('Passo 3 di 3');
    expect(panel()!.textContent).toContain('Inserisci il primo blocco');
  });

  it('il primo blocco completa la checklist e mostra la conferma', () => {
    const props = mount();

    clickButton('Compatta');
    clickButton('Chiaro');
    clickButton('Aggiungi un titolo');

    expect(props.onAddFirstBlock).toHaveBeenCalledTimes(1);
    const stored = loadOnboardingState(PROJECT_KEY);
    expect(isOnboardingComplete(stored)).toBe(true);
    expect(stored.completedSteps).toEqual(['width', 'palette', 'first-block']);
    expect(panel()!.textContent).toContain('Tutto pronto');

    clickButton('Chiudi');
    expect(panel()).toBeNull();
  });

  it('una checklist già completata non riappare al reload', () => {
    const props = mount();

    clickButton('Compatta');
    clickButton('Chiaro');
    clickButton('Aggiungi un titolo');
    clickButton('Chiudi');

    remount(props);
    expect(panel()).toBeNull();
  });

  it('Esc chiude l onboarding e lo marca come saltato', () => {
    mount();

    pressEscape();

    expect(panel()).toBeNull();
    expect(loadOnboardingState(PROJECT_KEY).skipped).toBe(true);
  });

  it('Esc non chiude l onboarding quando un dialog modale è aperto', () => {
    mount();
    const modal = document.createElement('div');
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    document.body.appendChild(modal);

    pressEscape();

    expect(panel()).not.toBeNull();
    modal.remove();
  });

  it('la navigazione a checklist permette di tornare al passo precedente', () => {
    mount();

    clickButton('Compatta');
    expect(panel()!.textContent).toContain('Passo 2 di 3');

    clickButton('Indietro');
    expect(panel()!.textContent).toContain('Passo 1 di 3');
  });

  it('uno stato corrotto non lancia e riparte dalla checklist vuota', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(vi.fn());
    window.localStorage.setItem(onboardingStorageKey('rotto'), '{non-json');

    const state = loadOnboardingState('rotto');

    expect(state).toEqual({
      version: 1,
      completedSteps: [],
      skipped: false,
    });
    expect(warn).toHaveBeenCalled();
  });

  it('lo storage è per progetto e non sovrascrive altri progetti', () => {
    const alpha = withSkipped(
      withStepCompleted(
        { version: 1, completedSteps: [], skipped: false },
        'width',
      ),
    );
    saveOnboardingState('alpha', alpha);

    const beta = loadOnboardingState('beta');
    expect(beta.completedSteps).toEqual([]);
    expect(beta.skipped).toBe(false);
    expect(loadOnboardingState('alpha')).toEqual(alpha);
  });

  it('la chiave draft è stabile e cambia quando si crea un nuovo progetto', () => {
    const first = ensureDraftOnboardingKey();
    expect(ensureDraftOnboardingKey()).toBe(first);

    const renewed = renewDraftOnboardingKey();
    expect(renewed).not.toBe(first);
    expect(ensureDraftOnboardingKey()).toBe(renewed);
  });
});
